import type { TicketingContext } from '../../../index.ts';
import { InvalidIdError } from '@unchainedshop/api';
import { log } from '@unchainedshop/logger';
import { isTicketProduction } from '../../../production.ts';
import { findTicketPerformance } from '../../../production-services.ts';
import { TicketPerformanceNotFoundError, TicketProductionNotFoundError } from '../../errors.ts';

/** Cancels the tickets of one performance in all categories, like cancelEvent per product. */
export default async function cancelTicketPerformance(
  _root: never,
  {
    productionId,
    startsAt,
    generateDiscount,
  }: { productionId: string; startsAt: Date; generateDiscount?: boolean },
  context: TicketingContext,
) {
  const { modules, userId, countryCode, currencyCode } = context;
  log(`mutation cancelTicketPerformance ${productionId}`, { userId });
  if (!productionId) throw new InvalidIdError({ productionId });
  const services = context.services.ticketing;
  const production = await modules.products.findProduct({ productId: productionId });
  if (!isTicketProduction(production)) throw new TicketProductionNotFoundError({ productionId });

  const slot = new Date(startsAt).toISOString();
  try {
    const performance = await findTicketPerformance(modules, production!, slot);
    let cancelled = 0;
    for (const { product } of performance) {
      const { cancelledCount } = await services.cancelTicketsForProduct(product._id, {
        generateDiscount,
        countryCode,
        currencyCode,
      });
      cancelled += cancelledCount;
    }
    return cancelled;
  } catch (error) {
    if (error.cause === 'TICKET_PERFORMANCE_NOT_FOUND')
      throw new TicketPerformanceNotFoundError({ productionId });
    throw error;
  }
}
