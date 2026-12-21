import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { TicketProductionNotFoundError } from '../../errors.ts';

export default async function unpublishTicketProduction(
  _root: never,
  { productionId }: { productionId: string },
  context: TicketingContext,
) {
  log(`mutation unpublishTicketProduction ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.unpublishTicketProduction(productionId);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    throw error;
  }
}
