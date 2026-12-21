import type { TicketingContext } from '../../../index.ts';
import { InvalidIdError } from '@unchainedshop/api';
import { log } from '@unchainedshop/logger';
import { TicketPerformanceNotFoundError, TicketProductionNotFoundError } from '../../errors.ts';

/** Cancels the tickets of one performance in all categories, with one credit and message per order. */
export default async function cancelTicketPerformance(
  _root: never,
  {
    productionId,
    startsAt,
    generateDiscount,
  }: { productionId: string; startsAt: Date; generateDiscount?: boolean },
  context: TicketingContext,
) {
  const { services, userId, countryCode, currencyCode } = context;
  log(`mutation cancelTicketPerformance ${productionId}`, { userId });
  if (!productionId) throw new InvalidIdError({ productionId });
  try {
    const { cancelledCount } = await services.ticketing.cancelTicketPerformance(
      { productionId, startsAt: new Date(startsAt).toISOString() },
      { generateDiscount, countryCode, currencyCode },
    );
    return cancelledCount;
  } catch (error) {
    if (error.cause === 'TICKET_PRODUCTION_NOT_FOUND')
      throw new TicketProductionNotFoundError({ productionId });
    if (error.cause === 'TICKET_PERFORMANCE_NOT_FOUND')
      throw new TicketPerformanceNotFoundError({ productionId });
    throw error;
  }
}
