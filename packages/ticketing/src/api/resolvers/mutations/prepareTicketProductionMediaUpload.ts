import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function prepareTicketProductionMediaUpload(
  _root: never,
  { productionId, mediaName }: { productionId: string; mediaName: string },
  context: TicketingContext,
) {
  log(`mutation prepareTicketProductionMediaUpload ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(
    () => services.prepareTicketProductionMediaUpload(productionId, mediaName, context),
    { productionId },
  );
}
