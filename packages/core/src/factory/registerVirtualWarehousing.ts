import {
  type TokenSurrogate,
  type WarehousingConfiguration,
  WarehousingProviderType,
} from '@unchainedshop/core-warehousing';
import { ProductType } from '@unchainedshop/core-products';
import {
  WarehousingAdapter,
  type WarehousingContext,
  type IPlugin,
  type IWarehousingAdapter,
  type WarehousingProtection,
} from '../core-index.ts';
import { pluginRegistry } from '../plugins/PluginRegistry.ts';

export default function registerVirtualWarehousing<Metadata = Record<string, any>>({
  adapterId,
  orderIndex = 0,
  tokenize,
  tokenMetadata,
  isInvalidateable,
  supply,
}: {
  adapterId: string;
  orderIndex?: number;
  supply?: WarehousingProtection['supply'];
  tokenize: (
    configuration: WarehousingConfiguration,
    context: WarehousingContext,
  ) => Promise<Omit<TokenSurrogate, 'userId' | 'productId' | 'orderPositionId'>[]>;

  tokenMetadata?: (
    serialNumber: string,
    referenceDate: Date,
    configuration: WarehousingConfiguration,
    context: WarehousingContext,
  ) => Promise<Metadata>;

  isInvalidateable?: (
    serialNumber: string,
    referenceDate: Date,
    configuration: WarehousingConfiguration,
    context: WarehousingContext,
  ) => Promise<boolean>;
}): IPlugin {
  const adapter: IWarehousingAdapter = {
    ...WarehousingAdapter,

    key: 'shop.unchained.warehousing.virtual.' + adapterId,
    label: 'Virtual Warehousing: ' + adapterId,
    version: '1.0.0',
    orderIndex,
    ...(supply && { protection: { ...WarehousingAdapter.protection, supply } }),

    initialConfiguration: [{ key: 'shipping-hub', value: 'Shipping Hub' }],

    typeSupported: (type) => {
      return type === WarehousingProviderType.VIRTUAL;
    },

    actions: (configuration, context) => {
      return {
        ...WarehousingAdapter.actions(configuration, context),

        isActive() {
          return context.product?.type === ProductType.TOKENIZED_PRODUCT;
        },

        configurationError() {
          return null;
        },

        async tokenize() {
          return tokenize(configuration, context);
        },

        async tokenMetadata(serialNumber, referenceDate) {
          if (tokenMetadata) {
            return tokenMetadata(serialNumber, referenceDate, configuration, context);
          }
          return null;
        },

        async isInvalidateable(serialNumber, referenceDate) {
          if (isInvalidateable) {
            return isInvalidateable(serialNumber, referenceDate, configuration, context);
          }
          return false;
        },
      };
    },
  };

  const plugin: IPlugin = {
    key: adapter.key,
    label: adapter.label,
    version: adapter.version,
    adapters: [adapter],
  };

  pluginRegistry.register(plugin);
  return plugin;
}
