import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { TicketPerformanceHasTicketsError, TicketProductionNotFoundError } from '../../errors.ts';

export default async function removeTicketProduction(
  _root: never,
  { productionId }: { productionId: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketProduction ${productionId}`, { userId: context.userId });
  try {
    await context.services.ticketing.removeTicketProduction(productionId, context);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_HAS_TICKETS')
      throw new TicketPerformanceHasTicketsError({ productionId });
    throw error;
  }
  return context.modules.products.findProduct({ productId: productionId });
}
