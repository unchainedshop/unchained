import { TokenStatus, type TokenSurrogate } from '@unchainedshop/core-warehousing';
import { WarehousingDirector } from '../directors/WarehousingDirector.ts';
import type { Modules } from '../modules.ts';
import { resolveTokenStatusService } from './resolveTokenStatus.ts';

export async function transferTokenService(
  this: Modules,
  { token, userId }: { token: TokenSurrogate; userId: string },
) {
  if (token.userId === userId) return null;
  if ((await resolveTokenStatusService.call(this, { token })) !== TokenStatus.CENTRALIZED) return null;
  const product = await this.products.findProduct({ productId: token.productId });
  if (!product) return null;

  const warehousingContext = { token, product, quantity: token.quantity };
  const meta = await WarehousingDirector.prepareTransfer(
    await WarehousingDirector.tokenIssuers(warehousingContext, { modules: this }),
    warehousingContext,
    userId,
    { modules: this },
  );
  if (!meta) return null;
  return this.warehousing.transferToken(token, userId, meta);
}
