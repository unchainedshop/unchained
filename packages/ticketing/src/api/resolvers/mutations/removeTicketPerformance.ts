import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function removeTicketPerformance(
  _root: never,
  { productionId, startsAt }: { productionId: string; startsAt: Date },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation removeTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  const slot = new Date(startsAt).toISOString();
  await withTicketProductionErrors(() => services.removeTicketPerformance(productionId, slot, context), {
    productionId,
    startsAt,
  });
  return context.modules.products.findProduct({ productId: productionId });
}
