import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { TicketProductionNotFoundError } from '../../errors.ts';

export default async function prepareTicketProductionMediaUpload(
  _root: never,
  { productionId, mediaName }: { productionId: string; mediaName: string },
  context: TicketingContext,
) {
  log(`mutation prepareTicketProductionMediaUpload ${productionId}`, { userId: context.userId });
  try {
    return await context.services.ticketing.prepareTicketProductionMediaUpload(
      productionId,
      mediaName,
      context,
    );
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    throw error;
  }
}
