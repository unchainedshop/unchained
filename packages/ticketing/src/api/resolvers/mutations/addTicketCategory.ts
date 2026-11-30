import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketCategoryInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function addTicketCategory(
  _root: never,
  { productionId, category }: { productionId: string; category: TicketCategoryInput },
  context: TicketingContext,
) {
  log(`mutation addTicketCategory ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(() => services.addTicketCategory(productionId, category), {
    productionId,
  });
}
