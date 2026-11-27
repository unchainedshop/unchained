import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketCategoryInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function addTicketCategory(
  _root: never,
  { productionId, category }: { productionId: string; category: TicketCategoryInput },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation addTicketCategory ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  return withTicketProductionErrors(() => services.addTicketCategory(productionId, category), {
    productionId,
  });
}
