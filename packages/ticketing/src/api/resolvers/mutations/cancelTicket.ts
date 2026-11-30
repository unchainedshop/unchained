import type { TicketingContext } from '../../../index.ts';
import { log } from '@unchainedshop/logger';
import { InvalidIdError, TokenNotFoundError } from '@unchainedshop/api';
import { TokenAlreadyRedeemedError } from '../../errors.ts';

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

  if (token.meta?.cancelled) {
    return token;
  }

  if (token.invalidatedDate) {
    throw new TokenAlreadyRedeemedError({ tokenId });
  }

  const ticketingServices = context.services.ticketing;

  // The check above read the ticket earlier; the service refuses a ticket that a scan redeems in
  // the meantime, so it is never both admitted and reimbursed.
  try {
    const result = await ticketingServices.cancelTicketWithDiscount(tokenId, {
      generateDiscount,
      countryCode,
      currencyCode,
      refuseRedeemed: true,
    });
    return result.token;
  } catch (error) {
    if ((error as Error)?.cause === 'TICKET_ALREADY_REDEEMED') {
      throw new TokenAlreadyRedeemedError({ tokenId });
    }
    throw error;
  }
}
