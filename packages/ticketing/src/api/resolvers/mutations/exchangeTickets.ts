import { InvalidIdError, ProductNotFoundError, TokenNotFoundError } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import {
  TicketAlreadyRedeemedError,
  TicketCanceledError,
  TicketExchangeInvalidError,
  TicketSoldOutError,
} from '../../errors.ts';

export default async function exchangeTickets(
  _root: never,
  { tokenIds, productId }: { tokenIds: string[]; productId: string },
  context: TicketingContext,
) {
  const { modules, userId } = context;
  log(`mutation exchangeTickets ${productId}`, { userId, tokenIds });

  if (!productId || !tokenIds?.length) throw new InvalidIdError({ productId, tokenIds });
  const target = await modules.products.findProduct({ productId });
  if (!target) throw new ProductNotFoundError({ productId });

  try {
    return await context.services.ticketing.exchangeTickets({ tokenIds, productId });
  } catch (error) {
    if (error.cause === 'TICKET_NOT_FOUND') throw new TokenNotFoundError({ tokenIds });
    if (error.cause === 'TICKET_EXCHANGE_INVALID')
      throw new TicketExchangeInvalidError({ productId, message: error.message });
    if (error.cause === 'TICKET_ALREADY_REDEEMED') throw new TicketAlreadyRedeemedError({ tokenIds });
    if (error.cause === 'TICKET_CANCELLED') throw new TicketCanceledError({ tokenIds });
    if (error.cause === 'TICKET_SOLD_OUT') throw new TicketSoldOutError({ productId });
    throw error;
  }
}
