import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { UpdateTicketProductionInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function updateTicketProduction(
  _root: never,
  { productionId, production }: { productionId: string; production: UpdateTicketProductionInput },
  context: TicketingContext,
) {
  log(`mutation updateTicketProduction ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(() => services.updateTicketProduction(productionId, production), {
    productionId,
  });
}
