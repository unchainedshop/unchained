import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { type ProductTokenization, ProductType } from '@unchainedshop/core-products';
import {
  ProductNotFoundError,
  InvalidIdError,
  ProductWrongStatusError,
  ProductSupplyBelowReservedError,
  mapServiceError,
} from '../../../errors.ts';

export default async function updateProductTokenization(
  root: never,
  { tokenization, productId }: { tokenization: ProductTokenization; productId: string },
  { modules, services, userId }: Context,
) {
  log(`mutation updateProductTokenization ${productId}`, { userId });

  if (!productId) throw new InvalidIdError({ productId });

  const product = await modules.products.findProduct({ productId });
  if (!product) throw new ProductNotFoundError({ productId });

  if (product?.type !== ProductType.TOKENIZED_PRODUCT)
    throw new ProductWrongStatusError({
      received: product?.type,
      required: ProductType.TOKENIZED_PRODUCT,
    });

  try {
    await services.products.updateProduct(productId, { tokenization });
  } catch (error) {
    throw mapServiceError(error, { ProductSupplyBelowReservedError });
  }

  return modules.products.findProduct({ productId });
}
