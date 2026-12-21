import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { UpdateTicketProductionInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  InvalidTicketSaleRulesError,
  TicketProductionNotFoundError,
} from '../../errors.ts';

export default async function updateTicketProduction(
  _root: never,
  { productionId, production }: { productionId: string; production: UpdateTicketProductionInput },
  context: TicketingContext,
) {
  log(`mutation updateTicketProduction ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.updateTicketProduction(productionId, production);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    if (error.cause === 'INVALID_TICKET_SALE_RULES')
      throw new InvalidTicketSaleRulesError({ productionId });
    throw error;
  }
}
