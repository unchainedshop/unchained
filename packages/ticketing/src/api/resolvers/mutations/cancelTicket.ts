import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { InvalidIdError, TokenNotFoundError } from '@unchainedshop/api';
import { TicketAlreadyRedeemedError } from '../../errors.ts';

export default async function cancelTicket(
  root: never,
  { tokenId, generateDiscount }: { tokenId: string; generateDiscount?: boolean },
  context: TicketingContext,
) {
  const { modules, userId, countryCode, currencyCode } = context;
  log(`mutation cancelTicket ${tokenId}`, { userId, generateDiscount });

  if (!tokenId) throw new InvalidIdError({ tokenId });

  const token = await modules.warehousing.findToken({ tokenId });
  if (!token) throw new TokenNotFoundError({ tokenId });

  try {
    const result = await context.services.ticketing.cancelTicketWithDiscount(tokenId, {
      generateDiscount,
      countryCode,
      currencyCode,
      refuseRedeemed: true,
    });
    return result.token;
  } catch (error) {
    if (error.cause === 'TICKET_ALREADY_REDEEMED') throw new TicketAlreadyRedeemedError({ tokenId });
    throw error;
  }
}
