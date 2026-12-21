import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { TicketProductionMediaNotFoundError, TicketProductionNotFoundError } from '../../errors.ts';

export default async function removeTicketProductionMedia(
  _root: never,
  { productionId, productMediaId }: { productionId: string; productMediaId: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketProductionMedia ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.removeTicketProductionMedia(productionId, productMediaId);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PRODUCTION_MEDIA_NOT_FOUND')
      throw new TicketProductionMediaNotFoundError({ productionId, productMediaId });
    throw error;
  }
}
