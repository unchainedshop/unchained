import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { TokenNotFoundError, TokenWrongStatusError, UserNotFoundError } from '../../../errors.ts';

export default async function transferToken(
  root: never,
  { tokenId, userId: toUserId }: { tokenId: string; userId: string },
  { modules, services, userId }: Context,
) {
  log(`mutation transferToken ${tokenId}`, { userId });

  const token = await modules.warehousing.findToken({ tokenId });
  if (!token) throw new TokenNotFoundError({ tokenId });
  if (!(await modules.users.userExists({ userId: toUserId }))) {
    throw new UserNotFoundError({ userId: toUserId });
  }
  if (!(await services.warehousing.transferToken({ token, fromUserId: userId!, toUserId }))) {
    throw new TokenWrongStatusError({ tokenId });
  }
  return true;
}
