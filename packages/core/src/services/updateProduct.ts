import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { WarehousingDirector } from '../directors/index.ts';

export async function updateProductService(
  this: Modules,
  productId: string,
  fields: Parameters<Modules['products']['update']>[1],
) {
  const supply = fields.tokenization?.supply;
  const product = fields.tokenization && (await this.products.findProduct({ productId }));
  if (product && !(await WarehousingDirector.setTokenSupply({ product, supply }, { modules: this }))) {
    throw createServiceError(
      'ProductSupplyBelowReservedError',
      `Supply ${supply} is below the sold and reserved units of ${productId}`,
      {
        productId,
        supply,
        reserved: await WarehousingDirector.countReservedTokens({ product }, { modules: this }),
      },
    );
  }
  return this.products.update(productId, fields);
}
