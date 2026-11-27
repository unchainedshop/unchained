import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function removeTicketCategory(
  _root: never,
  { productionId, code }: { productionId: string; code: string },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation removeTicketCategory ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  await withTicketProductionErrors(() => services.removeTicketCategory(productionId, code, context), {
    productionId,
    code,
  });
  return context.modules.products.findProduct({ productId: productionId });
}
