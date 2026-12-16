import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';
import { InvalidIdError, TokenNotFoundError, UserNotFoundError } from '../../../errors.ts';

export default async function updateTokenOwnership(
  root: never,
  { tokenId, walletAddress, userId }: { tokenId: string; walletAddress?: string; userId?: string },
  { modules, userId: currentUserId }: Context,
) {
  log(`mutation updateTokenOwnership ${tokenId}`, {
    userId: currentUserId,
  });

  if (!tokenId || !walletAddress === !userId) {
    throw new InvalidIdError({ tokenId, walletAddress, userId });
  }
  if (userId && !(await modules.users.userExists({ userId }))) throw new UserNotFoundError({ userId });

  const token = await modules.warehousing.updateTokenOwnership(
    walletAddress ? { tokenId, walletAddress } : { tokenId, userId: userId! },
  );
  if (!token) throw new TokenNotFoundError({ tokenId });
  return token;
}
