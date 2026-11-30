import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function addTicketPerformance(
  _root: never,
  { productionId, performance }: { productionId: string; performance: TicketPerformanceInput },
  context: TicketingContext,
) {
  log(`mutation addTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(() => services.addTicketPerformance(productionId, performance), {
    productionId,
  });
}
