import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import {
  TicketPerformanceHasTicketsError,
  TicketPerformanceNotFoundError,
  TicketProductionNotFoundError,
} from '../../errors.ts';

export default async function removeTicketPerformance(
  _root: never,
  { productionId, startsAt }: { productionId: string; startsAt: Date },
  context: TicketingContext,
) {
  log(`mutation removeTicketPerformance ${productionId}`, { userId: context.userId });
  const slot = new Date(startsAt).toISOString();
  try {
    await context.services.ticketing.removeTicketPerformance(productionId, slot, context);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_NOT_FOUND')
      throw new TicketPerformanceNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_HAS_TICKETS')
      throw new TicketPerformanceHasTicketsError({ productionId });
    throw error;
  }
  return context.modules.products.findProduct({ productId: productionId });
}
