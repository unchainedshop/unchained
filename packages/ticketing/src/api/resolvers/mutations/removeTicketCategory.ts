import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import {
  InvalidTicketProductionError,
  TicketCategoryNotFoundError,
  TicketPerformanceHasTicketsError,
  TicketProductionNotFoundError,
} from '../../errors.ts';

export default async function removeTicketCategory(
  _root: never,
  { productionId, code }: { productionId: string; code: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketCategory ${productionId}`, { userId: context.userId });
  try {
    await context.services.ticketing.removeTicketCategory(productionId, code, context);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_NOT_FOUND')
      throw new TicketCategoryNotFoundError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_HAS_TICKETS')
      throw new TicketPerformanceHasTicketsError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    throw error;
  }
  return context.modules.products.findProduct({ productId: productionId });
}
