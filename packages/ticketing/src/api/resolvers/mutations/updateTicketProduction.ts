import type { GraphQLResolveInfo } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { UpdateTicketProductionInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';
import { findTicketProductionInScope } from '../../production-access.ts';

export default async function updateTicketProduction(
  _root: never,
  { productionId, production }: { productionId: string; production: UpdateTicketProductionInput },
  context: TicketingContext,
  info: GraphQLResolveInfo,
) {
  log(`mutation updateTicketProduction ${productionId}`, { userId: context.userId });
  const services = context.services.ticketing;
  await findTicketProductionInScope(productionId, context, info);
  return withTicketProductionErrors(() => services.updateTicketProduction(productionId, production), {
    productionId,
  });
}
