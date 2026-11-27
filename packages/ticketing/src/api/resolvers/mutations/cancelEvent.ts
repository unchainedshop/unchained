import type { Context, GraphQLResolveInfo } from '@unchainedshop/api';
import { log } from '@unchainedshop/logger';
import { ProductStatus } from '@unchainedshop/core-products';
import { InvalidIdError, ProductNotFoundError, ProductWrongStatusError } from '@unchainedshop/api';
import { assertTicketEventInScope } from '../../roles.ts';

export default async function cancelEvent(
  root: never,
  { productId, generateDiscount }: { productId: string; generateDiscount?: boolean },
  context: Context,
  info: GraphQLResolveInfo,
) {
  const { modules, services, userId, countryCode, currencyCode } = context;
  log(`mutation cancelEvent ${productId}`, { userId });

  if (!productId) throw new InvalidIdError({ productId });

  const product = await modules.products.findProduct({ productId });
  if (!product) throw new ProductNotFoundError({ productId });

  // A role granted cancelTicket stays within its organizer scope.
  await assertTicketEventInScope(product, context, 'cancelTicket', info);

  if (product.status !== ProductStatus.ACTIVE) {
    throw new ProductWrongStatusError({ productId });
  }

  const ticketingServices = (services as unknown as any).ticketing;
  const result = await ticketingServices.cancelTicketsForProduct(productId, {
    generateDiscount,
    countryCode,
    currencyCode,
  });

  return result.cancelledCount;
}
