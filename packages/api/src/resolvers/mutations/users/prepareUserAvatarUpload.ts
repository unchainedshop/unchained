import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';
import { SignedURLPreparationError, mapServiceError } from '../../../errors.ts';

export default async function prepareUserAvatarUpload(
  root: never,
  params: { mediaName: string; userId: string },
  context: Context,
) {
  const { services, userId } = context;
  const normalizedUserId = params.userId || userId;

  log(`mutation prepareUserAvatarUpload ${normalizedUserId}`, {
    mediaName: params.mediaName,
    userId,
  });

  try {
    return await services.files.createSignedURL({
      directoryName: 'user-avatars',
      fileName: params.mediaName,
      meta: { userId: normalizedUserId },
    });
  } catch (error) {
    throw mapServiceError(error, { SignedURLPreparationError });
  }
}
