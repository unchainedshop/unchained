import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { TicketPerformanceInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function updateTicketPerformance(
  _root: never,
  {
    productionId,
    startsAt,
    performance,
  }: { productionId: string; startsAt: Date; performance: TicketPerformanceInput },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation updateTicketPerformance ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  const slot = new Date(startsAt).toISOString();
  return withTicketProductionErrors(
    () => services.updateTicketPerformance(productionId, slot, performance),
    { productionId, startsAt },
  );
}
