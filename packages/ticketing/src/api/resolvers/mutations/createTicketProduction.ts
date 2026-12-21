import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { CreateTicketProductionInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  InvalidTicketSaleRulesError,
  TicketCategoryNotFoundError,
  TicketPerformanceExistsError,
} from '../../errors.ts';

export default async function createTicketProduction(
  _root: never,
  { production }: { production: CreateTicketProductionInput },
  context: TicketingContext,
) {
  log('mutation createTicketProduction', { userId: context.userId });
  try {
    return await context.services.ticketing.createTicketProduction(production);
  } catch (error) {
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ message: error.message });
    if (error.cause === 'INVALID_TICKET_SALE_RULES') throw new InvalidTicketSaleRulesError();
    if (error.cause === 'TICKET_CATEGORY_NOT_FOUND') throw new TicketCategoryNotFoundError();
    if (error.cause === 'TICKET_PERFORMANCE_EXISTS') throw new TicketPerformanceExistsError();
    throw error;
  }
}
