import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { TokenWrongStatusError, UserNotFoundError } from '../../../errors.ts';
import { lockToken } from '../../lockToken.ts';

export default async function transferToken(
  root: never,
  { tokenId, userId: toUserId }: { tokenId: string; userId: string },
  context: Context,
) {
  const { modules, services, userId } = context;
  log(`mutation transferToken ${tokenId}`, { userId });

  await using token = await lockToken(context, tokenId);
  if (!(await modules.users.userExists({ userId: toUserId }))) {
    throw new UserNotFoundError({ userId: toUserId });
  }
  if (!(await services.warehousing.transferToken({ token, fromUserId: userId!, toUserId }))) {
    throw new TokenWrongStatusError({ tokenId });
  }
  return true;
}
