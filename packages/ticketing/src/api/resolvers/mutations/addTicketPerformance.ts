import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function addTicketPerformance(
  _root: never,
  { productionId, performance }: { productionId: string; performance: TicketPerformanceInput },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation addTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  return withTicketProductionErrors(() => services.addTicketPerformance(productionId, performance), {
    productionId,
  });
}
