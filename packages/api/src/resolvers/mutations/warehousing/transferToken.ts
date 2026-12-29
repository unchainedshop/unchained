import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { TokenNotFoundError, TokenWrongStatusError, UserNotFoundError } from '../../../errors.ts';

export default async function transferToken(
  root: never,
  { tokenId, userId: recipientId }: { tokenId: string; userId: string },
  { modules, services, userId }: Context,
) {
  log(`mutation transferToken ${tokenId}`, { userId });

  const token = await modules.warehousing.findToken({ tokenId });
  if (!token) throw new TokenNotFoundError({ tokenId });
  if (!(await modules.users.userExists({ userId: recipientId }))) {
    throw new UserNotFoundError({ userId: recipientId });
  }
  if (!(await services.warehousing.transferToken({ token, userId: recipientId }))) {
    throw new TokenWrongStatusError({ tokenId });
  }
  return true;
}
