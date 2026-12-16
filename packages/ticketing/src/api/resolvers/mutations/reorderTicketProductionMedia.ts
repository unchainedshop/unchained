import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function reorderTicketProductionMedia(
  _root: never,
  {
    productionId,
    sortKeys,
  }: { productionId: string; sortKeys: { productMediaId: string; sortKey: number }[] },
  context: TicketingContext,
) {
  log(`mutation reorderTicketProductionMedia ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(
    () => services.reorderTicketProductionMedia(productionId, sortKeys),
    { productionId },
  );
}
