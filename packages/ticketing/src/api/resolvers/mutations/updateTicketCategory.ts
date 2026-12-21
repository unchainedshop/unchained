import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketCategoryInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  TicketCategoryNotFoundError,
  TicketProductionNotFoundError,
  TicketSupplyBelowSoldError,
} from '../../errors.ts';

export default async function updateTicketCategory(
  _root: never,
  {
    productionId,
    code,
    category,
    applyToPerformances,
  }: {
    productionId: string;
    code: string;
    category: Omit<TicketCategoryInput, 'code'>;
    applyToPerformances?: boolean;
  },
  context: TicketingContext,
) {
  log(`mutation updateTicketCategory ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.updateTicketCategory(productionId, code, category, {
      applyToPerformances,
    });
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_NOT_FOUND')
      throw new TicketCategoryNotFoundError({ productionId });
    if (error.cause === 'TICKET_SUPPLY_BELOW_SOLD')
      throw new TicketSupplyBelowSoldError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    throw error;
  }
}
