import { type IPlugin } from '@unchainedshop/core';
import {
  InvalidateProductIdCachesWorker,
  configureInvalidateProductIdCachesAutoscheduling,
} from './adapter.ts';

export const InvalidateProductIdCachesPlugin: IPlugin = {
  key: 'shop.unchained.worker-plugin.invalidate-product-id-caches',
  label: 'Invalidate Product ID Caches Worker Plugin',
  version: '1.0.0',

  adapters: [InvalidateProductIdCachesWorker],

  onRegister: () => {
    configureInvalidateProductIdCachesAutoscheduling();
  },
};

export default InvalidateProductIdCachesPlugin;
