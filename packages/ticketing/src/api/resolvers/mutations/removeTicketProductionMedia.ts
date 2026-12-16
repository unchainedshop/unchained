import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function removeTicketProductionMedia(
  _root: never,
  { productionId, productMediaId }: { productionId: string; productMediaId: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketProductionMedia ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(
    () => services.removeTicketProductionMedia(productionId, productMediaId),
    { productionId, productMediaId },
  );
}
