import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function removeTicketPerformance(
  _root: never,
  { productionId, startsAt }: { productionId: string; startsAt: Date },
  context: TicketingContext,
) {
  log(`mutation removeTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  const slot = new Date(startsAt).toISOString();
  await withTicketProductionErrors(() => services.removeTicketPerformance(productionId, slot, context), {
    productionId,
    startsAt,
  });
  return context.modules.products.findProduct({ productId: productionId });
}
