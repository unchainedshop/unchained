import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import type { CreateTicketProductionInput } from '../../../production-services.ts';
import { withTicketProductionErrors } from '../../errors.ts';

export default async function createTicketProduction(
  _root: never,
  { production }: { production: CreateTicketProductionInput },
  context: TicketingContext,
) {
  log('mutation createTicketProduction', { userId: context.userId });
  const services = context.services.ticketing;
  return withTicketProductionErrors(() => services.createTicketProduction(production));
}
