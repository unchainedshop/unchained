import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import type { Product } from '@unchainedshop/core-products';
import { WarehousingDirector } from '../directors/WarehousingDirector.ts';
import type { Modules } from '../modules.ts';

export async function ercMetadataService(
  this: Modules,
  { product, token, locale }: { product: Product; token: TokenSurrogate; locale: Intl.Locale },
) {
  const warehousingContext = {
    product,
    token,
    locale,
    quantity: token?.quantity || 1,
    referenceDate: new Date(),
  };

  return await WarehousingDirector.tokenMetadata(
    await WarehousingDirector.tokenIssuers(warehousingContext, { modules: this }),
    warehousingContext,
    { modules: this },
  );
}
