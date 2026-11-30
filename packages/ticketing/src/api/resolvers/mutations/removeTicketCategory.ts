import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function removeTicketCategory(
  _root: never,
  { productionId, code }: { productionId: string; code: string },
  context: TicketingContext,
) {
  log(`mutation removeTicketCategory ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await withTicketProductionErrors(() => services.removeTicketCategory(productionId, code, context), {
    productionId,
    code,
  });
  return context.modules.products.findProduct({ productId: productionId });
}
