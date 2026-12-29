import { BaseAdapter, type IBaseAdapter } from '@unchainedshop/utils';
import type { DeliveryProvider } from '@unchainedshop/core-delivery';
import type { Product } from '@unchainedshop/core-products';
import type { Order, OrderPosition } from '@unchainedshop/core-orders';
import {
  type TokenSurrogate,
  type WarehousingConfiguration,
  type WarehousingModule,
  type WarehousingProviderType,
  warehousingSettings,
} from '@unchainedshop/core-warehousing';
import type { Modules } from '../modules.ts';

export const WarehousingError = {
  ADAPTER_NOT_FOUND: 'ADAPTER_NOT_FOUND',
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  INCOMPLETE_CONFIGURATION: 'INCOMPLETE_CONFIGURATION',
  WRONG_CREDENTIALS: 'WRONG_CREDENTIALS',
} as const;

export type WarehousingError = (typeof WarehousingError)[keyof typeof WarehousingError];

export interface WarehousingAdapterActions {
  configurationError: () => WarehousingError | null;
  isActive: () => boolean;
  stock: (referenceDate: Date) => Promise<number>;
  productionTime: (quantityToProduce: number) => Promise<number>;
  commissioningTime: (quantity: number) => Promise<number>;
  tokenize: () => Promise<Omit<TokenSurrogate, 'userId' | 'productId' | 'orderPositionId'>[]>;
  tokenMetadata: (tokenSerialNumber: string, referenceDate: Date) => Promise<any>;
  isInvalidateable: (tokenSerialNumber: string, referenceDate: Date) => Promise<boolean>;
  prepareTransfer: (toUserId: string) => Promise<Record<string, unknown> | null>;
}

export interface WarehousingContext {
  deliveryProvider?: DeliveryProvider;
  product?: Product;
  token?: TokenSurrogate;
  quantity?: number;
  referenceDate?: Date;
  locale?: Intl.Locale;
  order?: Order;
  orderPosition?: OrderPosition;
}

export interface WarehousingProtectionContext {
  product: Product;
  configuration: WarehousingConfiguration;
  orderId?: string;
  modules: Modules;
}

export interface WarehousingProtection {
  supply: (context: WarehousingProtectionContext) => Promise<number | null>;
  protectedQuantity: (context: WarehousingProtectionContext) => Promise<number>;
}

export type TokenHolds = Pick<
  WarehousingModule,
  | 'reserveTokens'
  | 'countAvailableTokens'
  | 'countReservedTokens'
  | 'setTokenSupply'
  | 'sellTokens'
  | 'restockTokens'
  | 'releaseTokenReservations'
  | 'transferTokenReservations'
  | 'findTokenReservations'
  | 'expireTokenReservations'
>;

export type WarehousingHolds = (unchainedAPI: { modules: Modules }) => TokenHolds;

export type IWarehousingAdapter = IBaseAdapter & {
  orderIndex: number;
  initialConfiguration: WarehousingConfiguration;
  typeSupported: (type: WarehousingProviderType) => boolean;
  protection?: WarehousingProtection;
  holds?: WarehousingHolds;

  actions: (config: WarehousingConfiguration, context: WarehousingContext) => WarehousingAdapterActions;
};

export const WarehousingAdapter: Omit<IWarehousingAdapter, 'key' | 'label' | 'version'> &
  Required<Pick<IWarehousingAdapter, 'protection' | 'holds'>> = {
  ...BaseAdapter,
  adapterType: Symbol.for('unchained:adapter:warehousing'),
  orderIndex: 0,

  protection: {
    supply: async ({ product }) => product.tokenization?.supply ?? null,
    protectedQuantity: async ({ product, orderId }) =>
      warehousingSettings.getProtectedQuantity({ productId: product._id, orderId }),
  },

  holds: ({ modules }) => modules.warehousing,

  typeSupported: () => {
    return false;
  },

  initialConfiguration: [],

  actions: () => {
    return {
      configurationError: () => WarehousingError.NOT_IMPLEMENTED,

      isActive: () => false,

      stock: async () => 0,

      productionTime: async () => 0,

      commissioningTime: async () => 0,

      tokenize: async () => [],

      tokenMetadata: async () => ({}),

      isInvalidateable: async () => true,

      prepareTransfer: async () => null,
    };
  },
};
