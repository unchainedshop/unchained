import { emit, registerEvents } from '@unchainedshop/events';
import {
  generateDbFilterById,
  generateDbObjectId,
  escapeRegexString,
  type mongodb,
  type ModuleInput,
} from '@unchainedshop/mongodb';
import {
  type WarehousingProvider,
  type WarehousingProviderType,
  WarehousingProvidersCollection,
} from '../db/WarehousingProvidersCollection.ts';
import { type TokenSurrogate, TokenSurrogateCollection } from '../db/TokenSurrogateCollection.ts';
import { TokenReservationsCollection } from '../db/TokenReservationsCollection.ts';
import { warehousingSettings, type WarehousingSettingsOptions } from '../warehousing-settings.ts';
import { configureTokenReservations } from './configureTokenReservations.ts';
import countTokenReservations from '../migrations/20261130120000-token-reservations.ts';
import { cached } from '@unchainedshop/cache';

interface TokenQuery {
  queryString?: string;
  userId?: string;
  walletAddressExists?: boolean;
}

const WAREHOUSING_PROVIDER_EVENTS: string[] = [
  'WAREHOUSING_PROVIDER_CREATE',
  'WAREHOUSING_PROVIDER_UPDATE',
  'WAREHOUSING_PROVIDER_REMOVE',
  'TOKEN_CREATED',
  'TOKEN_OWNERSHIP_CHANGED',
  'TOKEN_INVALIDATED',
];

export interface WarehousingProviderQuery {
  warehousingProviderIds?: string[];
  type?: WarehousingProviderType;
  includeDeleted?: boolean;
  queryString?: string;
}

export const buildFindSelector = ({
  includeDeleted = false,
  queryString,
  warehousingProviderIds,
  type,
}: WarehousingProviderQuery = {}): mongodb.Filter<WarehousingProvider> => {
  const selector: mongodb.Filter<WarehousingProvider> = includeDeleted ? {} : { deleted: null };

  if (warehousingProviderIds) {
    selector._id = { $in: warehousingProviderIds };
  }

  if (type) {
    selector.type = type;
  }

  if (queryString) {
    const regex = new RegExp(escapeRegexString(queryString), 'i');
    selector.$or = [{ _id: regex }, { adapterKey: regex }] as any;
  }

  return selector;
};
export const buildTokenFindSelector = ({ queryString, walletAddressExists, ...rest }: TokenQuery) => {
  const selector: mongodb.Filter<TokenSurrogate> = { ...(rest || {}) };
  if (queryString) {
    (selector as any).$text = { $search: queryString };
  }
  if (walletAddressExists !== undefined) {
    selector.walletAddress = walletAddressExists ? { $exists: true } : { $exists: false };
  }

  return selector;
};

export const configureWarehousingModule = async ({
  db,
  migrationRepository,
  options,
}: ModuleInput<WarehousingSettingsOptions>) => {
  countTokenReservations(migrationRepository);
  warehousingSettings.configureSettings(options);
  registerEvents(WAREHOUSING_PROVIDER_EVENTS);

  const WarehousingProviders = await WarehousingProvidersCollection(db);

  const allProviders = cached('warehousing-providers', async () =>
    WarehousingProviders.find({ deleted: null }, { sort: { created: 1, _id: 1 } }).toArray(),
  );
  const TokenSurrogates = await TokenSurrogateCollection(db);
  const TokenSerialCounters = db.collection<{ _id: string; last: number }>('token_serial_counters');
  const TokenReservations = await TokenReservationsCollection(db);

  return {
    ...configureTokenReservations(TokenReservations),

    // Queries
    count: async (query: WarehousingProviderQuery = {}): Promise<number> => {
      const providerCount = await WarehousingProviders.countDocuments(buildFindSelector(query));
      return providerCount;
    },

    async reserveTokenSerials(contractAddress: string | undefined, quantity: number, offset: number) {
      if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(offset))
        throw new Error('Invalid token serial range', { cause: 'TOKEN_SERIAL_RANGE_INVALID' });
      const key = { _id: contractAddress || '' };
      let counter = await TokenSerialCounters.findOneAndUpdate(
        key,
        { $inc: { last: quantity } },
        { returnDocument: 'after' },
      );
      if (!counter) {
        // Seed a new counter above any serial already issued before the upgrade.
        const latest = await TokenSurrogates.findOne(
          { contractAddress, tokenSerialNumber: { $regex: '^\\d+$' } },
          { sort: { tokenSerialNumber: -1 }, collation: { locale: 'en', numericOrdering: true } },
        );
        const floor = Math.max(offset, Number(latest?.tokenSerialNumber ?? 0));
        counter = await TokenSerialCounters.findOneAndUpdate(
          key,
          [{ $set: { last: { $add: [{ $ifNull: ['$last', floor] }, quantity] } } }],
          { upsert: true, returnDocument: 'after' },
        );
      }
      if (!counter || !Number.isSafeInteger(counter.last))
        throw new Error('Token serial range exhausted', { cause: 'TOKEN_SERIAL_RANGE_EXHAUSTED' });
      return counter.last - quantity + 1;
    },

    createTokens: async (tokens: TokenSurrogate[]): Promise<void> => {
      await TokenSurrogates.insertMany(tokens);
      for (const token of tokens) {
        await emit('TOKEN_CREATED', { token });
      }
    },

    findProvider: async (
      { warehousingProviderId }: { warehousingProviderId: string },
      options?: mongodb.FindOptions,
    ) => {
      return WarehousingProviders.findOne(generateDbFilterById(warehousingProviderId), options);
    },

    findToken: async ({ tokenId }: { tokenId: string }, options?: mongodb.FindOptions) => {
      return TokenSurrogates.findOne({ _id: tokenId }, options);
    },

    findTokens: async (selector: any, options?: mongodb.FindOptions): Promise<TokenSurrogate[]> => {
      return TokenSurrogates.find(buildTokenFindSelector(selector), options).toArray();
    },

    tokensCount: async (selector: any = {}): Promise<number> => {
      const tokenCount = await TokenSurrogates.countDocuments(buildTokenFindSelector(selector));
      return tokenCount;
    },

    findTokensForUser: async (
      params: { userId: string } | { walletAddresses: string[] },
      options?: mongodb.FindOptions,
    ): Promise<TokenSurrogate[]> => {
      const { userId, walletAddresses } = params as any;
      if (!userId && !walletAddresses)
        throw new Error('userId or walletAddresses must be provided for findTokensForUser');
      const selector = {
        $or: [
          walletAddresses && {
            walletAddress: { $in: walletAddresses || [] },
          },
          userId && {
            userId,
          },
        ].filter(Boolean),
      };

      const userTokens = await TokenSurrogates.find(selector, options).toArray();
      return userTokens;
    },

    findProviders: async (
      query: WarehousingProviderQuery = {},
      options: mongodb.FindOptions = { sort: { created: 1, _id: 1 } },
    ): Promise<WarehousingProvider[]> => {
      const providers = WarehousingProviders.find(buildFindSelector(query), options);
      return providers.toArray();
    },

    allProviders,

    providerExists: async ({
      warehousingProviderId,
    }: {
      warehousingProviderId: string;
    }): Promise<boolean> => {
      const providerCount = await WarehousingProviders.countDocuments(
        generateDbFilterById(warehousingProviderId, { deleted: null }),
        { limit: 1 },
      );
      return !!providerCount;
    },

    updateTokenOwnership: async (
      params:
        | {
            tokenId: string;
            userId: string;
          }
        | {
            tokenId: string;
            walletAddress: string;
          },
    ) => {
      // A repeated ownership report from the wallet worker must leave a saved pass valid.
      const owner =
        'userId' in params ? { userId: params.userId } : { walletAddress: params.walletAddress };
      const other = 'userId' in params ? 'walletAddress' : 'userId';
      const token = await TokenSurrogates.findOneAndUpdate(
        { _id: params.tokenId, $nor: [{ ...owner, [other]: null }] },
        { $set: owner, $unset: { [other]: 1 }, $inc: { ownershipVersion: 1 } },
        { returnDocument: 'after' },
      );
      if (!token) return TokenSurrogates.findOne({ _id: params.tokenId, ...owner });
      await emit('TOKEN_OWNERSHIP_CHANGED', { token });
      return token;
    },

    transferToken: async (token: TokenSurrogate, userId: string, meta: Record<string, unknown>) => {
      const transferred = await TokenSurrogates.findOneAndUpdate(
        { _id: token._id, userId: token.userId, invalidatedDate: null },
        {
          $set: {
            userId,
            ...Object.fromEntries(Object.entries(meta).map(([key, value]) => [`meta.${key}`, value])),
          },
          $inc: { ownershipVersion: 1 },
        },
        { returnDocument: 'after' },
      );
      if (!transferred) return null;
      await emit('TOKEN_OWNERSHIP_CHANGED', { token: transferred });
      return transferred;
    },

    invalidateToken: async (tokenId: string) => {
      const token = await TokenSurrogates.findOneAndUpdate(
        { _id: tokenId, invalidatedDate: null },
        {
          $set: {
            invalidatedDate: new Date(),
          },
        },
        {
          returnDocument: 'after',
        },
      );
      if (!token) return null;
      await emit('TOKEN_INVALIDATED', { token });
      return token;
    },

    buildAccessKeyFromToken: async (token: TokenSurrogate): Promise<string> => {
      const secret = process.env.UNCHAINED_SECRET;
      if (!secret) {
        throw new Error('Token access keys need the UNCHAINED_SECRET environment variable.', {
          cause: 'UNCHAINED_SECRET_MISSING',
        });
      }
      // Keep already printed tickets valid until ownership actually changes.
      const holder = token.walletAddress || token.userId;
      const payload = token.ownershipVersion
        ? JSON.stringify([token._id, holder, token.ownershipVersion, secret])
        : [token._id, holder, secret].join('');
      const msgUint8 = new TextEncoder().encode(payload);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

      return hashHex;
    },

    // Mutations
    create: async (
      doc: Omit<WarehousingProvider, '_id' | 'created'> & Pick<Partial<WarehousingProvider>, '_id'>,
    ) => {
      const { insertedId: warehousingProviderId } = await WarehousingProviders.insertOne({
        _id: generateDbObjectId(),
        created: new Date(),
        ...doc,
      });

      const warehousingProvider = (await WarehousingProviders.findOne({
        _id: warehousingProviderId,
      })) as WarehousingProvider;
      await allProviders.invalidate();
      await emit('WAREHOUSING_PROVIDER_CREATE', { warehousingProvider });
      return warehousingProvider;
    },

    update: async (warehousingProviderId: string, doc: Partial<WarehousingProvider>) => {
      const warehousingProvider = await WarehousingProviders.findOneAndUpdate(
        { _id: warehousingProviderId },
        {
          $set: {
            updated: new Date(),
            ...doc,
          },
        },
        { returnDocument: 'after' },
      );
      if (!warehousingProvider) return null;
      await allProviders.invalidate();
      await emit('WAREHOUSING_PROVIDER_UPDATE', { warehousingProvider });
      return warehousingProvider;
    },

    delete: async (providerId: string) => {
      const warehousingProvider = await WarehousingProviders.findOneAndUpdate(
        generateDbFilterById(providerId),
        {
          $set: {
            deleted: new Date(),
          },
        },
        { returnDocument: 'after' },
      );
      if (!warehousingProvider) return null;
      await allProviders.invalidate();
      await emit('WAREHOUSING_PROVIDER_REMOVE', { warehousingProvider });
      return warehousingProvider;
    },
  };
};

export type WarehousingModule = Awaited<ReturnType<typeof configureWarehousingModule>>;
