import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  InvalidTicketSaleRulesError,
  TicketCategoryNotFoundError,
  TicketPerformanceExistsError,
  TicketProductionNotFoundError,
} from '../../errors.ts';

export default async function addTicketPerformance(
  _root: never,
  { productionId, performance }: { productionId: string; performance: TicketPerformanceInput },
  context: TicketingContext,
) {
  log(`mutation addTicketPerformance ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.addTicketPerformance(productionId, performance);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_EXISTS')
      throw new TicketPerformanceExistsError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_NOT_FOUND')
      throw new TicketCategoryNotFoundError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    if (error.cause === 'INVALID_TICKET_SALE_RULES')
      throw new InvalidTicketSaleRulesError({ productionId });
    throw error;
  }
}
