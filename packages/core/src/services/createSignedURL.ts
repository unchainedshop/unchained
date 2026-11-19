import { getFileFromFileData, type SignedFileUpload } from '@unchainedshop/core-files';
import { getFileAdapter } from '../utils/getFileAdapter.ts';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';

export async function createSignedURLService(
  this: Modules,
  { directoryName, fileName, meta }: { directoryName: string; fileName: string; meta?: any },
) {
  const fileUploadAdapter = getFileAdapter(meta);
  const preparedFileData = await fileUploadAdapter.createSignedURL(directoryName, fileName, {
    modules: this,
  });
  if (!preparedFileData)
    throw createServiceError('SignedURLPreparationError', 'Could not prepare signed URL');
  const fileData = getFileFromFileData(preparedFileData, meta);
  const fileId = await this.files.create(fileData);
  const file = await this.files.findFile({ fileId });

  return {
    ...file,
    putURL: preparedFileData.putURL as string,
  } as SignedFileUpload;
}
