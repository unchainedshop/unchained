import { type IPlugin } from '@unchainedshop/core';
import { InvalidateFilterCacheWorker, configureInvalidateFilterCacheAutoscheduling } from './adapter.ts';

export const InvalidateFilterCachePlugin: IPlugin = {
  key: 'shop.unchained.worker-plugin.invalidate-filter-cache',
  label: 'Invalidate Filter Cache Worker Plugin',
  version: '1.0.0',

  adapters: [InvalidateFilterCacheWorker],

  onRegister: () => {
    configureInvalidateFilterCacheAutoscheduling();
  },
};

export default InvalidateFilterCachePlugin;
