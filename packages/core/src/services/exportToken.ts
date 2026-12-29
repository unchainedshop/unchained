import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import type { Modules } from '../modules.ts';

export async function exportTokenService(
  this: Modules,
  {
    token,
    quantity,
    recipientWalletAddress,
  }: { token: TokenSurrogate; quantity: number; recipientWalletAddress: string },
) {
  await using lock = await this.orders.acquireLock(token._id, 'token');
  const lockedToken = await this.warehousing.findToken({ tokenId: token._id });
  if (!lockedToken || lockedToken.ownershipVersion !== token.ownershipVersion) return null;
  if (lockedToken.walletAddress && !lockedToken.userId) return null;

  await this.worker.addWorkIfNotExists(
    {
      type: 'EXPORT_TOKEN',
      retries: 5,
      input: { token: lockedToken, quantity, recipientWalletAddress },
    },
    (item) => item.input?.token?._id === lockedToken._id,
  );
  return lockedToken;
}
