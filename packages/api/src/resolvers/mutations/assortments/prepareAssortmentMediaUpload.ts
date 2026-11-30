import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { SignedURLPreparationError, mapServiceError } from '../../../errors.ts';

export default async function prepareAssortmentMediaUpload(
  root: never,
  { mediaName, assortmentId }: { mediaName: string; assortmentId: string },
  context: Context,
) {
  const { services, userId } = context;
  log('mutation prepareAssortmentMediaUpload', { mediaName, userId });

  try {
    return await services.files.createSignedURL({
      directoryName: 'assortment-media',
      fileName: mediaName,
      meta: { assortmentId },
    });
  } catch (error) {
    throw mapServiceError(error, { SignedURLPreparationError });
  }
}
