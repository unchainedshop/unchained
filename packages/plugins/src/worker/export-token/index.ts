import { type IPlugin } from '@unchainedshop/core';
import { ExportTokenWorker } from './adapter.ts';

// Plugin definition
export const ExportTokenPlugin: IPlugin = {
  key: 'shop.unchained.worker-plugin.export-token',
  label: 'Export Token Worker Plugin',
  version: '1.0.0',

  adapters: [ExportTokenWorker],
};

export default ExportTokenPlugin;
