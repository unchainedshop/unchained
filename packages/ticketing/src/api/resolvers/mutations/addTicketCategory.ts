import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketCategoryInput } from '../../../production-services.ts';
import {
  InvalidTicketProductionError,
  TicketCategoryExistsError,
  TicketProductionNotFoundError,
} from '../../errors.ts';

export default async function addTicketCategory(
  _root: never,
  { productionId, category }: { productionId: string; category: TicketCategoryInput },
  context: TicketingContext,
) {
  log(`mutation addTicketCategory ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.addTicketCategory(productionId, category);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_CATEGORY_EXISTS') throw new TicketCategoryExistsError({ productionId });
    if (error.cause === 'INVALID_TICKET_PRODUCTION')
      throw new InvalidTicketProductionError({ productionId, message: error.message });
    throw error;
  }
}
