import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function removeTicketProduction(
  _root: never,
  { productionId }: { productionId: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketProduction ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await withTicketProductionErrors(() => services.removeTicketProduction(productionId, context), {
    productionId,
  });
  return context.modules.products.findProduct({ productId: productionId });
}
