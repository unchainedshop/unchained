import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';

export async function updateProductService(
  this: Modules,
  productId: string,
  fields: Parameters<Modules['products']['update']>[1],
) {
  const supply = fields.tokenization?.supply;
  if (fields.tokenization && !(await this.warehousing.setTokenSupply(productId, supply))) {
    throw createServiceError(
      'ProductSupplyBelowReservedError',
      `Supply ${supply} is below the sold and reserved units of ${productId}`,
      { productId, supply, reserved: await this.warehousing.countReservedTokens(productId) },
    );
  }
  return this.products.update(productId, fields);
}
