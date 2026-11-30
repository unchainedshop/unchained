import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketCategoryInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function updateTicketCategory(
  _root: never,
  {
    productionId,
    code,
    category,
    applyToPerformances,
  }: {
    productionId: string;
    code: string;
    category: Omit<TicketCategoryInput, 'code'>;
    applyToPerformances?: boolean;
  },
  context: TicketingContext,
) {
  log(`mutation updateTicketCategory ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(
    () => services.updateTicketCategory(productionId, code, category, { applyToPerformances }),
    { productionId, code },
  );
}
