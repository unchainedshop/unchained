import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  InvalidTicketSaleRulesError,
  TicketCategoryNotFoundError,
  TicketPerformanceExistsError,
  TicketPerformanceNotFoundError,
  TicketProductionNotFoundError,
  TicketSupplyBelowSoldError,
} from '../../errors.ts';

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
  const slot = new Date(startsAt).toISOString();
  try {
    return await context.services.ticketing.updateTicketPerformance(productionId, slot, performance);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_NOT_FOUND')
      throw new TicketPerformanceNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_EXISTS')
      throw new TicketPerformanceExistsError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_NOT_FOUND')
      throw new TicketCategoryNotFoundError({ productionId });
    if (error.cause === 'TICKET_SUPPLY_BELOW_SOLD')
      throw new TicketSupplyBelowSoldError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    if (error.cause === 'INVALID_TICKET_SALE_RULES')
      throw new InvalidTicketSaleRulesError({ productionId });
    throw error;
  }
}
