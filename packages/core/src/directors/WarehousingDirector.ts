import type { IBaseDirector } from '@unchainedshop/utils';
import {
  type WarehousingProvider,
  type TokenSurrogate,
  WarehousingProviderType,
  warehousingSettings,
} from '@unchainedshop/core-warehousing';
import { type Product, ProductType } from '@unchainedshop/core-products';
import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:core');

import { DeliveryDirector } from './DeliveryDirector.ts';
import {
  type IWarehousingAdapter,
  type TokenHolds,
  type WarehousingContext,
  WarehousingError,
  WarehousingAdapter,
} from './WarehousingAdapter.ts';
import type { Modules } from '../modules.ts';
import { registryDirector } from './registryDirector.ts';

export interface EstimatedDispatch {
  shipping?: Date;
  earliestDelivery?: Date;
}

export type EstimatedStock = { quantity: number } | null;

export interface WarehousingInterface {
  _id: string;
  label: string;
  version: string;
}

interface UnchainedAPI {
  modules: Modules;
}

export type IWarehousingDirector = IBaseDirector<IWarehousingAdapter> & {
  supportedProviders: (
    warehousingContext: WarehousingContext,
    unchainedAPI: UnchainedAPI,
  ) => Promise<WarehousingProvider[]>;

  tokenIssuers: (
    warehousingContext: WarehousingContext,
    unchainedAPI: UnchainedAPI,
  ) => Promise<WarehousingProvider[]>;

  reserveTokens: (
    input: { product: Product; orderId: string; quantity: number; expires?: Date | null },
    unchainedAPI: UnchainedAPI,
  ) => Promise<number | null>;
  countAvailableTokens: (
    input: { product: Product; orderId?: string },
    unchainedAPI: UnchainedAPI,
  ) => Promise<number | null>;
  countReservedTokens: (input: { product: Product }, unchainedAPI: UnchainedAPI) => Promise<number>;
  setTokenSupply: (
    input: { product: Product; supply?: number | null },
    unchainedAPI: UnchainedAPI,
  ) => Promise<boolean>;
  sellTokens: (
    input: { product: Product; orderId: string },
    unchainedAPI: UnchainedAPI,
  ) => Promise<void>;
  restockTokens: (
    input: { token: TokenSurrogate; quantity: number },
    unchainedAPI: UnchainedAPI,
  ) => Promise<void>;

  releaseTokenReservations: (
    input: { orderId: string; keep?: Record<string, number> },
    unchainedAPI: UnchainedAPI,
  ) => Promise<void>;
  transferTokenReservations: (
    input: { fromOrderId: string; toOrderId: string },
    unchainedAPI: UnchainedAPI,
  ) => Promise<void>;
  findTokenReservations: (
    input: { orderId?: string; expires?: null },
    unchainedAPI: UnchainedAPI,
  ) => ReturnType<TokenHolds['findTokenReservations']>;
  tokenHolds: (unchainedAPI: UnchainedAPI) => TokenHolds[];

  tokenMetadata: (
    virtualProviders: WarehousingProvider[],
    warehousingContext: WarehousingContext & { token: { tokenSerialNumber: string } },
    unchainedAPI,
  ) => Promise<any>;

  isInvalidateable: (
    virtualProviders: WarehousingProvider[],
    warehousingContext: WarehousingContext & { token: { tokenSerialNumber: string } },
    unchainedAPI,
  ) => Promise<any>;

  prepareTransfer: (
    virtualProviders: WarehousingProvider[],
    warehousingContext: WarehousingContext,
    toUserId: string,
    unchainedAPI,
  ) => Promise<Record<string, unknown> | null>;

  actions: (
    warehousingProvider: WarehousingProvider,
    warehousingContext: WarehousingContext,
    unchainedAPI: { modules: Modules },
  ) => Promise<{
    configurationError: () => WarehousingError | null;
    isActive: () => boolean;
    estimatedStock: () => Promise<EstimatedStock>;
    estimatedDispatch: () => Promise<EstimatedDispatch>;
    tokenize: () => Promise<TokenSurrogate[]>;
    tokenMetadata: (tokenSerialNumber: string) => Promise<any>;
    isInvalidateable: (tokenSerialNumber: string) => Promise<boolean>;
    prepareTransfer: (toUserId: string) => Promise<Record<string, unknown> | null>;
  }>;
};

const getReferenceDate = (context: WarehousingContext) => {
  return context && context.referenceDate ? context.referenceDate : new Date();
};

export const WarehousingDirector: IWarehousingDirector = {
  ...registryDirector<IWarehousingAdapter>(WarehousingAdapter.adapterType!),

  actions: async (warehousingProvider, warehousingContext, unchainedAPI) => {
    const Adapter = WarehousingDirector.getAdapter(warehousingProvider.adapterKey);

    if (!Adapter) {
      throw new Error(`Warehousing Plugin ${warehousingProvider.adapterKey} not available`);
    }
    const context = {
      warehousingProviderId: warehousingProvider._id,
      ...warehousingContext,
      ...unchainedAPI,
    };
    const adapter = Adapter.actions(warehousingProvider.configuration, context);

    const throughputTime = async (referenceDate) => {
      try {
        const { quantity } = context;
        const stock = await adapter.stock(referenceDate);
        const notInStockQuantity = Math.max((quantity || 1) - stock, 0);
        const productionTime = await adapter.productionTime(notInStockQuantity);
        const commissioningTime = await adapter.commissioningTime(quantity || 1);
        return Math.max(commissioningTime + productionTime, 0);
      } catch (error) {
        logger.error(error);
        return NaN;
      }
    };

    return {
      configurationError: () => {
        try {
          const error = adapter.configurationError();
          return error;
        } catch {
          return WarehousingError.ADAPTER_NOT_FOUND;
        }
      },

      isActive: () => {
        try {
          return adapter.isActive();
        } catch (error) {
          logger.error(error);
          return false;
        }
      },

      estimatedStock: async () => {
        try {
          const { product } = context;
          if (
            warehousingProvider.type === WarehousingProviderType.VIRTUAL &&
            product?.type === ProductType.TOKENIZED_PRODUCT
          ) {
            const { holds, limits } = inventoryOf(warehousingProvider, product, unchainedAPI);
            const quantity = await holds.countAvailableTokens(await limits());
            return quantity === null ? null : { quantity };
          }
          const referenceDate = getReferenceDate(context);
          const quantity = await adapter.stock(referenceDate);
          return {
            quantity,
          };
        } catch (error) {
          logger.error(error);
          return null;
        }
      },

      estimatedDispatch: async () => {
        try {
          const { deliveryProvider } = context;
          const referenceDate = getReferenceDate(context);

          const warehousingThroughputTime = await throughputTime(referenceDate);
          if (!Number.isFinite(warehousingThroughputTime)) {
            return {};
          }

          // Calculate shipping date
          const shippingTimestamp = referenceDate.getTime() + warehousingThroughputTime;
          const shipping = new Date(shippingTimestamp);

          // Calculate earliest delivery date
          const actions = await DeliveryDirector.actions(deliveryProvider!, context, unchainedAPI);
          const deliveryThroughputTime =
            await actions.estimatedDeliveryThroughput(warehousingThroughputTime);
          const earliestDelivery = Number.isFinite(deliveryThroughputTime)
            ? new Date(shippingTimestamp + deliveryThroughputTime!)
            : undefined;

          return {
            shipping,
            earliestDelivery,
          };
        } catch (error) {
          logger.error(error);
          return {};
        }
      },

      tokenMetadata: async (tokenSerialNumber) => {
        try {
          const referenceDate = getReferenceDate(context);
          const tokenMetadata = await adapter.tokenMetadata(tokenSerialNumber, referenceDate);
          return tokenMetadata;
        } catch (error) {
          logger.error(error);
          return {};
        }
      },

      isInvalidateable: async (tokenSerialNumber) => {
        try {
          const referenceDate = getReferenceDate(context);
          const isInvalidateable = await adapter.isInvalidateable(tokenSerialNumber, referenceDate);
          return isInvalidateable;
        } catch (error) {
          logger.error(error);
          return false;
        }
      },

      prepareTransfer: async (toUserId) => {
        try {
          return await adapter.prepareTransfer(toUserId);
        } catch (error) {
          logger.error(error);
          return null;
        }
      },

      tokenize: async () => {
        try {
          const tokens = await adapter.tokenize();
          const { order, orderPosition } = warehousingContext;
          return tokens.map((token) => {
            return {
              ...token,
              userId: order!.userId,
              productId: orderPosition!.productId,
              orderPositionId: orderPosition!._id,
              warehousingProviderId: warehousingProvider._id,
            };
          });
        } catch (error) {
          logger.error(error);
          return [];
        }
      },
    };
  },

  async supportedProviders(warehousingContext, unchainedAPI) {
    const providers = (
      await Promise.all(
        (await unchainedAPI.modules.warehousing.allProviders()).map(async (provider) => {
          // A provider whose plugin is not registered (removed, renamed or not deployed yet)
          // must not break every cart, so it counts as inactive
          if (!WarehousingDirector.getAdapter(provider.adapterKey)) {
            logger.warn('Warehousing provider skipped, its adapter is not registered', {
              warehousingProviderId: provider._id,
              adapterKey: provider.adapterKey,
            });
            return [];
          }
          const actions = await WarehousingDirector.actions(provider, warehousingContext, unchainedAPI);
          return actions.isActive() ? [provider] : [];
        }),
      )
    ).flat();

    return warehousingSettings.filterSupportedProviders(
      { providers, ...warehousingContext },
      unchainedAPI,
    );
  },

  async tokenIssuers(warehousingContext, unchainedAPI) {
    const issuers = (
      await WarehousingDirector.supportedProviders(warehousingContext, unchainedAPI)
    ).filter(({ type }) => type === WarehousingProviderType.VIRTUAL);
    const issuerId = warehousingContext.token?.warehousingProviderId;
    const issuer =
      issuerId &&
      (await unchainedAPI.modules.warehousing.allProviders()).find(({ _id }) => _id === issuerId);
    if (!issuer || !WarehousingDirector.getAdapter(issuer.adapterKey)) return issuers;
    return [issuer, ...issuers.filter(({ _id }) => _id !== issuerId)];
  },

  async reserveTokens({ product, orderId, quantity, expires }, unchainedAPI) {
    const { holds, limits } = await ownerInventory(product, unchainedAPI);
    return holds.reserveTokens({ ...(await limits(orderId)), orderId, quantity, expires });
  },

  async countAvailableTokens({ product, orderId }, unchainedAPI) {
    const { holds, limits } = await ownerInventory(product, unchainedAPI);
    return holds.countAvailableTokens(await limits(orderId));
  },

  async countReservedTokens({ product }, unchainedAPI) {
    return (await ownerInventory(product, unchainedAPI)).holds.countReservedTokens(product._id);
  },

  async setTokenSupply({ product, supply }, unchainedAPI) {
    return (await ownerInventory(product, unchainedAPI)).holds.setTokenSupply(product._id, supply);
  },

  async sellTokens({ product, orderId }, unchainedAPI) {
    const { holds } = await ownerInventory(product, unchainedAPI);
    await holds.sellTokens({ productId: product._id, orderId });
  },

  async restockTokens({ token, quantity }, unchainedAPI) {
    const issuer = (await unchainedAPI.modules.warehousing.allProviders()).find(
      ({ _id }) => _id === token.warehousingProviderId,
    );
    await holdsOf(issuer, unchainedAPI).restockTokens({ productId: token.productId, quantity });
  },

  async releaseTokenReservations({ orderId, keep }, unchainedAPI) {
    for (const holds of WarehousingDirector.tokenHolds(unchainedAPI)) {
      await holds.releaseTokenReservations(orderId, keep);
    }
  },

  async transferTokenReservations({ fromOrderId, toOrderId }, unchainedAPI) {
    for (const holds of WarehousingDirector.tokenHolds(unchainedAPI)) {
      await holds.transferTokenReservations(fromOrderId, toOrderId);
    }
  },

  async findTokenReservations(query, unchainedAPI) {
    return (
      await Promise.all(
        WarehousingDirector.tokenHolds(unchainedAPI).map((holds) => holds.findTokenReservations(query)),
      )
    ).flat();
  },

  tokenHolds(unchainedAPI) {
    const factories = new Set([
      WarehousingAdapter.holds,
      ...WarehousingDirector.getAdapters().map((adapter) => adapter.holds ?? WarehousingAdapter.holds),
    ]);
    return [...factories].map((holds) => holds(unchainedAPI));
  },

  // The first active virtual provider answers for the token. A later provider must not be able
  // to override its answer, e.g. turn an entry window's false into true.
  async tokenMetadata(virtualProviders, warehousingContext, unchainedAPI) {
    const activeActions = await findFirstActiveActions(
      virtualProviders,
      warehousingContext,
      unchainedAPI,
    );
    if (!activeActions) return null;
    return activeActions.tokenMetadata(warehousingContext.token.tokenSerialNumber);
  },

  async isInvalidateable(virtualProviders, warehousingContext, unchainedAPI) {
    const activeActions = await findFirstActiveActions(
      virtualProviders,
      warehousingContext,
      unchainedAPI,
    );
    if (!activeActions) return null;
    return activeActions.isInvalidateable(warehousingContext.token.tokenSerialNumber);
  },

  async prepareTransfer(virtualProviders, warehousingContext, toUserId, unchainedAPI) {
    const activeActions = await findFirstActiveActions(
      virtualProviders,
      warehousingContext,
      unchainedAPI,
    );
    if (!activeActions) return null;
    return activeActions.prepareTransfer(toUserId);
  },
};

async function findFirstActiveActions(
  virtualProviders: WarehousingProvider[],
  warehousingContext: WarehousingContext,
  unchainedAPI,
) {
  for (const provider of virtualProviders) {
    const currentActions = await WarehousingDirector.actions(provider, warehousingContext, unchainedAPI);
    if (currentActions.isActive()) return currentActions;
  }
  return null;
}

function adapterOf(provider?: WarehousingProvider) {
  return (provider && WarehousingDirector.getAdapter(provider.adapterKey)) || WarehousingAdapter;
}

function holdsOf(provider: WarehousingProvider | undefined, unchainedAPI: UnchainedAPI) {
  return (adapterOf(provider).holds ?? WarehousingAdapter.holds)(unchainedAPI);
}

function inventoryOf(
  provider: WarehousingProvider | undefined,
  product: Product,
  unchainedAPI: UnchainedAPI,
) {
  const protection = adapterOf(provider).protection ?? WarehousingAdapter.protection;
  const context = {
    product,
    configuration: provider?.configuration ?? [],
    modules: unchainedAPI.modules,
  };
  return {
    holds: holdsOf(provider, unchainedAPI),
    limits: async (orderId?: string) => {
      const protectedQuantity = await protection.protectedQuantity({ ...context, orderId });
      if (!Number.isSafeInteger(protectedQuantity) || protectedQuantity < 0) {
        throw new Error('The protected quantity must be a non-negative integer');
      }
      return { productId: product._id, supply: await protection.supply(context), protectedQuantity };
    },
  };
}

async function ownerInventory(product: Product, unchainedAPI: UnchainedAPI) {
  const [owner] = await WarehousingDirector.tokenIssuers({ product }, unchainedAPI);
  return inventoryOf(owner, product, unchainedAPI);
}
