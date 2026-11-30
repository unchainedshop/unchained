import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';
import { SignedURLPreparationError, mapServiceError } from '../../../errors.ts';

export default async function prepareProductMediaUpload(
  root: never,
  { mediaName, productId }: { mediaName: string; productId: string },
  context: Context,
) {
  const { services, userId } = context;
  log('mutation prepareProductMediaUpload', { mediaName, userId });

  try {
    return await services.files.createSignedURL({
      directoryName: 'product-media',
      fileName: mediaName,
      meta: { productId },
    });
  } catch (error) {
    throw mapServiceError(error, { SignedURLPreparationError });
  }
}
