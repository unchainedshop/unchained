import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { TicketProductionMediaNotFoundError, TicketProductionNotFoundError } from '../../errors.ts';

export default async function reorderTicketProductionMedia(
  _root: never,
  {
    productionId,
    sortKeys,
  }: { productionId: string; sortKeys: { productMediaId: string; sortKey: number }[] },
  context: TicketingContext,
) {
  log(`mutation reorderTicketProductionMedia ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.reorderTicketProductionMedia(productionId, sortKeys);
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PRODUCTION_MEDIA_NOT_FOUND')
      throw new TicketProductionMediaNotFoundError({ productionId });
    throw error;
  }
}
