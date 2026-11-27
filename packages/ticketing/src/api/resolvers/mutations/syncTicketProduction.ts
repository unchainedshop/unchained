import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function syncTicketProduction(
  _root: never,
  { productionId }: { productionId: string },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation syncTicketProduction ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  return withTicketProductionErrors(() => services.syncTicketProduction(productionId), {
    productionId,
  });
}
