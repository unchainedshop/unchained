import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function syncTicketProduction(
  _root: never,
  { productionId }: { productionId: string },
  context: TicketingContext,
) {
  log(`mutation syncTicketProduction ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(() => services.syncTicketProduction(productionId), {
    productionId,
  });
}
