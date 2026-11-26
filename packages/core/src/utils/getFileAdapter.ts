import { FileDirector } from '../directors/FileDirector.ts';

export const getFileAdapter = (meta?: { isPrivate?: boolean }) => {
  const adapters = FileDirector.getAdapters();
  if (adapters.length === 0) throw Error('No file adapter found.');

  // For now we return the first file upload adapter without further filter options
  const adapter = adapters[0];
  if (meta?.isPrivate && adapter.supportsPrivateUploads === false)
    throw new Error(`File adapter ${adapter.key} does not support private uploads`, {
      cause: 'FILE_ADAPTER_PRIVATE_UPLOADS_UNSUPPORTED',
    });
  return adapter;
};
