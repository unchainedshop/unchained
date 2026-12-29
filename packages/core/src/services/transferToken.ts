import { TokenStatus, type TokenSurrogate } from '@unchainedshop/core-warehousing';
import { WarehousingDirector } from '../directors/WarehousingDirector.ts';
import type { Modules } from '../modules.ts';
import { resolveTokenStatusService } from './resolveTokenStatus.ts';

export async function transferTokenService(
  this: Modules,
  { token, fromUserId, toUserId }: { token: TokenSurrogate; fromUserId: string; toUserId: string },
) {
  await using lock = await this.orders.acquireLock(token._id, 'token');
  const lockedToken = await this.warehousing.findToken({ tokenId: token._id });
  if (lockedToken?.userId !== fromUserId || fromUserId === toUserId) return null;
  if ((await resolveTokenStatusService.call(this, { token: lockedToken })) !== TokenStatus.CENTRALIZED) {
    return null;
  }
  const product = await this.products.findProduct({ productId: lockedToken.productId });
  if (!product) return null;

  const warehousingContext = { token: lockedToken, product, quantity: lockedToken.quantity };
  const meta = await WarehousingDirector.prepareTransfer(
    await WarehousingDirector.tokenIssuers(warehousingContext, { modules: this }),
    warehousingContext,
    toUserId,
    { modules: this },
  );
  if (!meta) return null;
  return this.warehousing.transferToken(lockedToken, toUserId, meta);
}
