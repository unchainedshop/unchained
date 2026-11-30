import { InvalidIdError, ProductNotFoundError, TokenNotFoundError } from '@unchainedshop/api';
import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import {
  TicketExchangeInvalidError,
  TicketSoldOutError,
  TokenAlreadyRedeemedError,
} from '../../errors.ts';

const EXCHANGE_ERRORS = {
  TICKET_NOT_FOUND: TokenNotFoundError,
  TICKET_EXCHANGE_INVALID: TicketExchangeInvalidError,
  TICKET_ALREADY_REDEEMED: TokenAlreadyRedeemedError,
  TICKET_SOLD_OUT: TicketSoldOutError,
};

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
    const ErrorClass = EXCHANGE_ERRORS[(error as Error)?.cause as keyof typeof EXCHANGE_ERRORS];
    if (ErrorClass) throw new ErrorClass({ productId, tokenIds, message: (error as Error).message });
    throw error;
  }
}
