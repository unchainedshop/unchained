import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function updateTicketPerformance(
  _root: never,
  {
    productionId,
    startsAt,
    performance,
  }: { productionId: string; startsAt: Date; performance: TicketPerformanceInput },
  context: TicketingContext,
) {
  log(`mutation updateTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  const slot = new Date(startsAt).toISOString();
  return withTicketProductionErrors(
    () => services.updateTicketPerformance(productionId, slot, performance),
    { productionId, startsAt },
  );
}
