import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { buildDbIndexes, generateDbObjectId, type mongodb } from '@unchainedshop/mongodb';
import { RendererTypes } from './template-registry.ts';

const DUPLICATE_KEY_ERROR = 11000;

/** A pass saved to Apple or Google Wallet; fingerprint and voided describe the version its holders have. */
export interface WalletPass {
  _id: string;
  tokenId: string;
  type: typeof RendererTypes.APPLE_WALLET | typeof RendererTypes.GOOGLE_WALLET;
  fingerprint: string | null;
  voided: boolean;
  created: Date;
  updated: Date;
  passTypeIdentifier?: string;
  serialNumber?: string;
  /** Apple device registrations belong to one issuance of the pass. */
  ownershipVersion?: number;
  registrations?: { deviceLibraryIdentifier: string; pushToken: string }[];
  link?: string;
}

/** The file rendered last for a cache key, with the fingerprint of the data it shows. */
export interface TicketRender {
  _id: string;
  fileId: string;
  fingerprint: string | null;
  created: Date;
  updated: Date;
}

export const WalletPassesCollection = (db: mongodb.Db) =>
  db.collection<WalletPass>('ticket_wallet_passes');

export const TicketRendersCollection = (db: mongodb.Db) => db.collection<TicketRender>('ticket_renders');

export const toSeconds = (date: Date) => new Date(Math.floor(date.getTime() / 1000) * 1000);

const nextLastModified = (previous: Date) =>
  new Date(Math.max(Date.now(), toSeconds(previous).getTime() + 1000));

/** Passes of a redeemed or cancelled ticket show it as no longer valid. */
export const isVoided = (token: Pick<TokenSurrogate, 'invalidatedDate' | 'meta'>) =>
  Boolean(token.invalidatedDate || token.meta?.cancelled);

export const configureWalletPasses = async (db: mongodb.Db) => {
  const WalletPasses = WalletPassesCollection(db);
  const TicketRenders = TicketRendersCollection(db);
  await buildDbIndexes(WalletPasses, [
    { index: { tokenId: 1 } },
    {
      index: { tokenId: 1, type: 1 },
      options: { unique: true, partialFilterExpression: { type: RendererTypes.GOOGLE_WALLET } },
    },
    {
      index: { passTypeIdentifier: 1, serialNumber: 1 },
      options: { unique: true, partialFilterExpression: { type: RendererTypes.APPLE_WALLET } },
    },
    { index: { passTypeIdentifier: 1, 'registrations.deviceLibraryIdentifier': 1 } },
    { index: { voided: 1, tokenId: 1 } },
  ]);

  const upsertWalletPass = async (
    filter: mongodb.Filter<WalletPass>,
    update: mongodb.UpdateFilter<WalletPass>,
  ) => {
    try {
      await WalletPasses.updateOne(filter, update, { upsert: true });
    } catch (error) {
      if ((error as { code?: number })?.code !== DUPLICATE_KEY_ERROR) throw error;
      await WalletPasses.updateOne(filter, update);
    }
  };

  const findWalletPass = (walletPassId: string) => WalletPasses.findOne({ _id: walletPassId });

  const findAppleWalletPass = (passTypeIdentifier: string, serialNumber: string) =>
    WalletPasses.findOne({ type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber });

  const findGoogleWalletPass = (tokenId: string) =>
    WalletPasses.findOne({ tokenId, type: RendererTypes.GOOGLE_WALLET });

  const walletPassExists = async (tokenId: string) =>
    Boolean(await WalletPasses.countDocuments({ tokenId }, { limit: 1 }));

  /** The tickets whose saved passes still show them as valid. */
  const findTokenIdsOfValidWalletPasses = () => WalletPasses.distinct('tokenId', { voided: false });

  /** Records a rendered Apple pass; an existing record keeps the version its holders have. */
  const addAppleWalletPass = async (
    token: TokenSurrogate,
    {
      passTypeIdentifier,
      serialNumber,
      fingerprint,
    }: { passTypeIdentifier: string; serialNumber: string; fingerprint: string },
  ) => {
    const now = new Date();
    await upsertWalletPass(
      { type: RendererTypes.APPLE_WALLET, passTypeIdentifier, serialNumber },
      {
        $setOnInsert: {
          _id: generateDbObjectId(),
          tokenId: token._id,
          ownershipVersion: token.ownershipVersion ?? 0,
          fingerprint,
          voided: isVoided(token),
          registrations: [],
          created: now,
          updated: now,
        },
      },
    );
  };

  const saveGoogleWalletPass = async (
    token: TokenSurrogate,
    { fingerprint, link }: { fingerprint: string; link: string },
  ) => {
    const now = new Date();
    await upsertWalletPass(
      { tokenId: token._id, type: RendererTypes.GOOGLE_WALLET },
      {
        $set: { fingerprint, voided: isVoided(token), link, updated: now },
        $setOnInsert: { _id: generateDbObjectId(), created: now },
      },
    );
  };

  /**
   * Gives the Apple passes of a ticket the version of the fingerprint and returns those this call
   * updated, so concurrent updates announce a version once.
   */
  const updateAppleWalletPassFingerprints = async (token: TokenSurrogate, fingerprint: string) => {
    const ownershipVersion = token.ownershipVersion ?? 0;
    const outdatedPasses = await WalletPasses.find({
      tokenId: token._id,
      type: RendererTypes.APPLE_WALLET,
      fingerprint: { $ne: fingerprint },
    }).toArray();
    const updatedPasses = await Promise.all(
      outdatedPasses.map(async (walletPass) => {
        // Retire pre-upgrade registrations and earlier holders before sending any pushes.
        // A late render of an earlier version must never retire the new holder's pass.
        if (walletPass.ownershipVersion !== ownershipVersion) {
          if ((walletPass.ownershipVersion ?? -1) < ownershipVersion) {
            await WalletPasses.deleteOne({ _id: walletPass._id });
          }
          return null;
        }
        return WalletPasses.findOneAndUpdate(
          { _id: walletPass._id, fingerprint: walletPass.fingerprint },
          {
            $set: {
              fingerprint,
              voided: isVoided(token),
              updated: nextLastModified(walletPass.updated),
            },
          },
          { returnDocument: 'after' },
        );
      }),
    );
    return updatedPasses.filter((walletPass) => walletPass !== null);
  };

  const removeAppleWalletPassPushTokens = async (walletPassId: string, pushTokens: string[]) => {
    await WalletPasses.updateOne(
      { _id: walletPassId },
      { $pull: { registrations: { pushToken: { $in: pushTokens } } } },
    );
  };

  const registerDeviceForAppleWalletPass = async (
    walletPassId: string,
    { deviceLibraryIdentifier, pushToken }: { deviceLibraryIdentifier: string; pushToken: string },
  ) => {
    const result = await WalletPasses.updateOne(
      { _id: walletPassId, 'registrations.deviceLibraryIdentifier': { $ne: deviceLibraryIdentifier } },
      { $push: { registrations: { deviceLibraryIdentifier, pushToken } } },
    );
    return Boolean(result.modifiedCount);
  };

  const unregisterDeviceForAppleWalletPass = async (
    walletPassId: string,
    deviceLibraryIdentifier: string,
  ) => {
    await WalletPasses.updateOne(
      { _id: walletPassId },
      { $pull: { registrations: { deviceLibraryIdentifier } } },
    );
  };

  const findUpdatedAppleWalletPasses = (
    passTypeIdentifier: string,
    deviceLibraryIdentifier: string,
    passesUpdatedSince?: Date,
  ) =>
    WalletPasses.find({
      type: RendererTypes.APPLE_WALLET,
      passTypeIdentifier,
      'registrations.deviceLibraryIdentifier': deviceLibraryIdentifier,
      ...(passesUpdatedSince && { updated: { $gt: passesUpdatedSince } }),
    }).toArray();

  /** The file rendered last for a cache key, if it shows the data of the fingerprint. */
  const findTicketRender = (cacheKey: string, fingerprint: string) =>
    TicketRenders.findOne({ _id: cacheKey, fingerprint });

  /** Points a cache key at a newly rendered file and returns the record it replaces. */
  const replaceTicketRender = (
    cacheKey: string,
    { fileId, fingerprint }: Pick<TicketRender, 'fileId' | 'fingerprint'>,
  ) => {
    const now = new Date();
    return TicketRenders.findOneAndUpdate(
      { _id: cacheKey },
      { $set: { fileId, fingerprint, updated: now }, $setOnInsert: { created: now } },
      { upsert: true, returnDocument: 'before' },
    );
  };

  return {
    findWalletPass,
    findAppleWalletPass,
    findGoogleWalletPass,
    walletPassExists,
    findTokenIdsOfValidWalletPasses,
    addAppleWalletPass,
    saveGoogleWalletPass,
    updateAppleWalletPassFingerprints,
    removeAppleWalletPassPushTokens,
    registerDeviceForAppleWalletPass,
    unregisterDeviceForAppleWalletPass,
    findUpdatedAppleWalletPasses,
    findTicketRender,
    replaceTicketRender,
  };
};
