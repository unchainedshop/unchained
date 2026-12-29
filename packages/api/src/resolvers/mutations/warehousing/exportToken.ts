import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';

import { InvalidIdError, TokenWrongStatusError } from '../../../errors.ts';
import { lockToken } from '../../lockToken.ts';

export default async function exportToken(
  root: never,
  {
    tokenId,
    quantity,
    recipientWalletAddress,
  }: { tokenId: string; quantity: number; recipientWalletAddress: string },
  context: Context,
) {
  const { modules, userId } = context;
  log(`mutation exportToken ${tokenId}`, {
    userId,
  });

  if (!tokenId) throw new InvalidIdError({ tokenId });

  await using token = await lockToken(context, tokenId);

  if (token.walletAddress && !token.userId) {
    throw new TokenWrongStatusError({ tokenId });
  }

  await modules.worker.addWorkIfNotExists(
    {
      type: 'EXPORT_TOKEN',
      retries: 5,
      input: {
        token,
        quantity,
        recipientWalletAddress,
      },
    },
    (item) => item.input?.token?._id === token._id,
  );

  return modules.warehousing.findToken({ tokenId });
}
