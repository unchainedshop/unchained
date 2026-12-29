import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';

import { InvalidIdError, TokenNotFoundError, TokenWrongStatusError } from '../../../errors.ts';

export default async function exportToken(
  root: never,
  {
    tokenId,
    quantity,
    recipientWalletAddress,
  }: { tokenId: string; quantity: number; recipientWalletAddress: string },
  { modules, services, userId }: Context,
) {
  log(`mutation exportToken ${tokenId}`, {
    userId,
  });

  if (!tokenId) throw new InvalidIdError({ tokenId });

  const token = await modules.warehousing.findToken({ tokenId });
  if (!token) throw new TokenNotFoundError({ tokenId });

  if (!(await services.warehousing.exportToken({ token, quantity, recipientWalletAddress }))) {
    throw new TokenWrongStatusError({ tokenId });
  }

  return modules.warehousing.findToken({ tokenId });
}
