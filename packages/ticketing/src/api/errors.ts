import { createError } from '@unchainedshop/api';

export const TokenAlreadyRedeemedError = createError(
  'TokenAlreadyRedeemedError',
  'The ticket has already been redeemed',
);

// Buying tickets (validateTicketOrderPosition). Cart mutations return the code in
// extensions.code, checkoutCart as OrderCheckoutError detailCode.

export const TicketSoldOutError = createError('TicketSoldOutError', 'Not enough tickets left');

export const TicketEventCancelledError = createError(
  'TicketEventCancelledError',
  'The event has been cancelled',
);

export const TicketNotOnSaleError = createError(
  'TicketNotOnSaleError',
  'Tickets for this event are not on sale',
);

export const TicketSaleNotStartedError = createError(
  'TicketSaleNotStartedError',
  'The ticket sale has not started yet',
);

export const TicketSaleEndedError = createError('TicketSaleEndedError', 'The ticket sale has ended');

export const TicketOrderLimitExceededError = createError(
  'TicketOrderLimitExceededError',
  'Too many tickets for this event in one order',
);

// Redeeming tickets at the gate (scanTicket).

export const TicketCanceledError = createError(
  'TicketCanceledError',
  'The ticket or its event has been cancelled',
);

export const TicketAlreadyRedeemedError = createError(
  'TicketAlreadyRedeemedError',
  'The ticket has already been redeemed',
);

export const TicketWrongEventError = createError(
  'TicketWrongEventError',
  'The ticket is for another event',
);

export const TicketNotRedeemableError = createError(
  'TicketNotRedeemableError',
  'The ticket cannot be redeemed now',
);

export const TicketAccessKeyInvalidError = createError(
  'TicketAccessKeyInvalidError',
  'The ticket code does not match the ticket (outdated or forged)',
);

export const InvalidTicketSaleRulesError = createError(
  'InvalidTicketSaleRulesError',
  'Sale rules need a date or whole minutes before the start for salesStart and salesEnd and a maxPerOrder of at least 0',
);

export const TicketProductionNotFoundError = createError(
  'TicketProductionNotFoundError',
  'Ticket production not found',
);

export const TicketPerformanceNotFoundError = createError(
  'TicketPerformanceNotFoundError',
  'The production has no performance with this start',
);

export const TicketProductionMediaNotFoundError = createError(
  'TicketProductionMediaNotFoundError',
  'The production has no image with this id',
);

export const TicketPerformanceExistsError = createError(
  'TicketPerformanceExistsError',
  'The production already has a performance with this start',
);

export const TicketPerformanceHasTicketsError = createError(
  'TicketPerformanceHasTicketsError',
  "Can't be removed while tickets exist",
);

export const TicketExchangeInvalidError = createError(
  'TicketExchangeInvalidError',
  'The tickets cannot move to this event',
);

export const TicketSupplyBelowSoldError = createError(
  'TicketSupplyBelowSoldError',
  'The supply cannot be lower than the tickets that are sold or reserved',
);

export const TicketCategoryNotFoundError = createError(
  'TicketCategoryNotFoundError',
  'The production has no ticket category with this code',
);

export const TicketCategoryExistsError = createError(
  'TicketCategoryExistsError',
  'The production already has a ticket category with this code',
);

export const InvalidTicketProductionError = createError(
  'InvalidTicketProductionError',
  'Invalid production, performance, category or price',
);

export const TicketPerformanceManagedError = createError(
  'TicketPerformanceManagedError',
  'The start and category of a performance are changed through its production',
);

export const OrderDiscountCodeUsageLimitExceededError = createError(
  'OrderDiscountCodeUsageLimitExceededError',
  'Order discount code usage limit exceeded',
);
