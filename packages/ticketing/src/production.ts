import type { UnchainedCore } from '@unchainedshop/core';
import { ProductType, type Product } from '@unchainedshop/core-products';

/**
 * A ticket production is a CONFIGURABLE_PRODUCT with this tag. Its variants are the performances:
 * one TOKENIZED_PRODUCT per start (variation `slot`) and ticket category (variation `category`).
 */
export const TICKET_PRODUCTION_TAG = 'ticket-production';

export const isTicketProduction = (product?: Pick<Product, 'type' | 'tags'> | null): boolean =>
  product?.type === ProductType.CONFIGURABLE_PRODUCT &&
  Boolean(product.tags?.includes(TICKET_PRODUCTION_TAG));

export async function findPerformanceParent(
  products: UnchainedCore['modules']['products'],
  productId: string,
  { allowCatalogProxy = false } = {},
) {
  const parents = await products.findProducts({
    type: ProductType.CONFIGURABLE_PRODUCT,
    includeDrafts: true,
    proxyAssignmentProductIds: [productId],
    ...(allowCatalogProxy ? {} : { tags: [TICKET_PRODUCTION_TAG], limit: 1 }),
  });
  // A shop's custom sale rules can also read metadata from an ordinary configurable product.
  if (allowCatalogProxy) return parents.find(isTicketProduction) ?? parents[0] ?? null;
  return parents[0] ?? null;
}
