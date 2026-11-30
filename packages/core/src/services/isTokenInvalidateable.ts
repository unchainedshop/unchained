import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import type { Product } from '@unchainedshop/core-products';
import type { Modules } from '../modules.ts';
import { WarehousingDirector } from '../directors/WarehousingDirector.ts';
import { tokenIssuersService } from './tokenIssuers.ts';

export async function isTokenInvalidateableService(
  this: Modules,
  {
    token,
    product: providedProduct,
  }: {
    token: TokenSurrogate;
    product?: Product;
  },
): Promise<boolean> {
  const product = providedProduct || (await this.products.findProduct({ productId: token.productId }));
  if (!product) return false;

  const warehousingContext = {
    token,
    product,
    quantity: token?.quantity || 1,
    referenceDate: new Date(),
  };

  const isInvalidateable = await WarehousingDirector.isInvalidateable(
    await tokenIssuersService.call(this, warehousingContext),
    warehousingContext,
    { modules: this },
  );

  return !!isInvalidateable;
}
