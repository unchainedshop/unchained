import type { TicketingModule } from './module.ts';
import { type Bound, type UnchainedCore, WarehousingDirector } from '@unchainedshop/core';
import { type Product, ProductStatus } from '@unchainedshop/core-products';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { TicketEventProperty, isTicketCancelled, isTicketEventCancelled } from './event-details.ts';
import { findTicketIssuerSettings, generateTicketId } from './warehousing/ticket/adapter.ts';
import { TicketingMessageTypes } from './templates/index.ts';
import { TicketingEventTypes, emitTicketingEvent } from './events.ts';
import productionServices, {
  type TicketProductionServices,
  findTicketPerformance,
  findTicketProduction,
} from './production-services.ts';
import { findPerformanceParent } from './production.ts';
import renderServices, {
  type TicketRenderServices,
  requestWalletPassRefresh,
} from './render-services.ts';

type Modules = UnchainedCore['modules'];
type TicketingModules = Modules & TicketingModule;

const { START, CATEGORY } = TicketEventProperty;

export interface DiscountOptions {
  generateDiscount?: boolean;
  countryCode?: string;
  currencyCode?: string;
}

export interface CancelTicketOptions extends DiscountOptions {
  /**
   * Refuse a redeemed ticket instead of cancelling it, also when a scan redeems it while the
   * cancellation runs: throws an Error with cause `TICKET_ALREADY_REDEEMED`.
   */
  refuseRedeemed?: boolean;
}

const purchaseOf = (token: TokenSurrogate) => ({
  orderId: typeof token.meta?.orderId === 'string' ? token.meta.orderId : undefined,
  userId: token.userId || undefined,
});

/** Tickets are reimbursed at their catalog price in the country and currency of their order. */
async function findReimbursementPrice(
  modules: Modules,
  product: Product | null | undefined,
  orderId: string | undefined,
  options: DiscountOptions,
) {
  const order = orderId ? await modules.orders.findOrder({ orderId }) : null;
  const { countryCode, currencyCode } = order ?? options;
  if (!product || !countryCode) return null;
  return modules.products.prices.price(product, { countryCode, currencyCode });
}

// The cancellation is written first, so TOKEN_INVALIDATED and the refreshed wallet passes already
// see a cancelled ticket, and its seat goes back on sale once. Tickets redeemed earlier are not
// invalidated again and keep their date. With onlyValid nothing happens (null) unless the ticket is
// still valid when the cancel is written.
async function cancelAndInvalidateTicket(
  modules: Modules,
  tokenId: string,
  { onlyValid, meta }: { onlyValid?: boolean; meta?: Record<string, unknown> } = {},
): Promise<TokenSurrogate | null> {
  const { passes } = modules as TicketingModules;
  const cancelledToken = await passes.cancelTicket(tokenId, { onlyValid, meta });
  if (!cancelledToken && onlyValid) return null;
  if (cancelledToken) {
    await WarehousingDirector.restockTokens(
      { token: cancelledToken, quantity: cancelledToken.quantity },
      { modules },
    );
  }
  const invalidatedToken = await modules.warehousing.invalidateToken(tokenId);
  if (cancelledToken || invalidatedToken) await requestWalletPassRefresh.call(modules, tokenId);
  return invalidatedToken || cancelledToken;
}

async function cancelTicketsOfEvents(
  modules: Modules,
  productIds: string[],
  options?: DiscountOptions,
): Promise<{
  cancelledCount: number;
}> {
  const { passes } = modules as TicketingModules;
  const tokensToCancel = await modules.warehousing.findTokens({
    productId: { $in: productIds },
    'meta.cancelled': null,
  });

  const purchases = new Map<
    string,
    {
      orderId?: string;
      userId?: string;
      productId: string;
      quantities: Map<string, number>;
      discount?: { discountCode: string; amount: number; currencyCode: string };
    }
  >();
  for (const token of tokensToCancel) {
    const { orderId, userId } = purchaseOf(token);
    if (!orderId && !userId) continue;
    const key = orderId ? `order:${orderId}` : `user:${userId}`;
    const purchase = purchases.get(key) ?? {
      orderId,
      userId,
      productId: token.productId,
      quantities: new Map(),
    };
    purchase.quantities.set(
      token.productId,
      (purchase.quantities.get(token.productId) ?? 0) + token.quantity,
    );
    purchases.set(key, purchase);
  }

  // Issue credit before touching any ticket: a missing signing secret must not leave
  // tickets cancelled without the requested compensation.
  if (options?.generateDiscount && purchases.size > 0) {
    const products = new Map<string, Product | null>();
    for (const productId of productIds) {
      products.set(productId, await modules.products.findProduct({ productId }));
    }
    for (const purchase of purchases.values()) {
      let amount = 0;
      let currencyCode: string | undefined;
      for (const [productId, quantity] of purchase.quantities) {
        const price = await findReimbursementPrice(
          modules,
          products.get(productId),
          purchase.orderId,
          options,
        );
        if (!price?.amount) continue;
        amount += price.amount * quantity;
        currencyCode ??= price.currencyCode;
      }
      if (!amount || !currencyCode) continue;
      const discountCode = await passes.generateDiscountCode(amount, currencyCode);
      purchase.discount = { discountCode, amount, currencyCode };
    }
  }

  for (const token of tokensToCancel) {
    const cancelledToken = await cancelAndInvalidateTicket(modules, token._id);
    await emitTicketingEvent(TicketingEventTypes.TICKET_CANCELLED, {
      token: cancelledToken || token,
    });
  }

  const cancelledDate = new Date();
  for (const productId of productIds) {
    await modules.products.update(productId, {
      'meta.cancelled': true,
      'meta.cancelledDate': cancelledDate,
    });
    await emitTicketingEvent(TicketingEventTypes.TICKET_EVENT_CANCELLED, {
      productId,
      cancelledCount: tokensToCancel.filter((token) => token.productId === productId).length,
    });
  }

  await Promise.allSettled(
    [...purchases.values()].map(async ({ orderId, userId, productId, discount }) => {
      await modules.worker.addWork({
        type: 'MESSAGE',
        input: {
          template: TicketingMessageTypes.EVENT_CANCELLED,
          productId,
          userId,
          orderId,
          discountCode: discount?.discountCode,
          discountAmount: discount?.amount,
          discountCurrencyCode: discount?.currencyCode,
        },
      });
    }),
  );

  return { cancelledCount: tokensToCancel.length };
}

async function cancelTicketsForProduct(this: Modules, productId: string, options?: DiscountOptions) {
  return cancelTicketsOfEvents(this, [productId], options);
}

/** Cancels one date of a production in all its categories, with one credit and message per order. */
async function cancelTicketPerformance(
  this: Modules,
  { productionId, startsAt }: { productionId: string; startsAt: string },
  options?: DiscountOptions,
) {
  const production = await findTicketProduction(this, productionId);
  const performance = await findTicketPerformance(this, production, startsAt);
  return cancelTicketsOfEvents(
    this,
    performance.map(({ product }) => product._id),
    options,
  );
}

async function cancelTicketWithDiscount(
  this: Modules,
  tokenId: string,
  options?: CancelTicketOptions,
): Promise<{ token: any }> {
  const { passes } = this as unknown as TicketingModules;
  const token = await this.warehousing.findToken({ tokenId });
  if (!token || token.meta?.cancelled) return { token };
  if (options?.refuseRedeemed && token.invalidatedDate)
    throw new Error(`Ticket ${tokenId} has already been redeemed`, { cause: 'TICKET_ALREADY_REDEEMED' });

  let discountCode: string | undefined;
  let discountAmount: number | undefined;
  let discountCurrencyCode: string | undefined;

  const { orderId, userId } = purchaseOf(token);
  if (options?.generateDiscount) {
    const product = await this.products.findProduct({ productId: token.productId });
    const price = await findReimbursementPrice(this, product, orderId, options);
    if (price?.amount) {
      discountAmount = price.amount * token.quantity;
      discountCode = await passes.generateDiscountCode(discountAmount, price.currencyCode);
      discountCurrencyCode = price.currencyCode;
    }
  }

  const cancelledToken = await cancelAndInvalidateTicket(this, tokenId, {
    onlyValid: options?.refuseRedeemed,
  });
  if (!cancelledToken && options?.refuseRedeemed) {
    // A scan or another cancellation got there after the read above. The code issued for this
    // attempt is dropped unsent, so the ticket is reimbursed at most once and never after entry.
    const current = await this.warehousing.findToken({ tokenId });
    if (!current || current.meta?.cancelled) return { token: current };
    throw new Error(`Ticket ${tokenId} has already been redeemed`, { cause: 'TICKET_ALREADY_REDEEMED' });
  }
  await emitTicketingEvent(TicketingEventTypes.TICKET_CANCELLED, {
    token: cancelledToken || token,
  });

  if (orderId || userId) {
    await this.worker.addWork({
      type: 'MESSAGE',
      input: {
        template: TicketingMessageTypes.TICKET_CANCELLED,
        tokenId,
        userId,
        orderId,
        discountCode,
        discountAmount,
        discountCurrencyCode,
      },
    });
  }

  return { token: cancelledToken };
}

const EXCHANGE_CLEARED_META = ['cancelled', 'cancelledDate', 'exchangedTo'];

/**
 * Moves tickets to the same category on another date of their production, all or none: the seats
 * of that date are reserved first, then each ticket is cancelled and replaced by one with the same
 * purchase, owner and project metadata. A retry creates the replacements a failed run left out and
 * moves nothing twice.
 * No credit, no message: subscribe to TICKET_EXCHANGED to tell the buyer.
 */
async function exchangeTickets(
  this: Modules,
  { tokenIds, productId }: { tokenIds: string[]; productId: string },
): Promise<TokenSurrogate[]> {
  const { passes } = this as TicketingModules;
  const target = await this.products.findProduct({ productId });
  const production = await findPerformanceParent(this.products, productId);
  if (target?.status !== ProductStatus.ACTIVE || !production || isTicketEventCancelled(target)) {
    throw new Error(`Event ${productId} does not take exchanged tickets`, {
      cause: 'TICKET_EXCHANGE_INVALID',
    });
  }
  const tokens = await this.warehousing.findTokens({ _id: { $in: tokenIds } });
  if (tokens.length !== new Set(tokenIds).size) {
    throw new Error('Ticket not found', { cause: 'TICKET_NOT_FOUND' });
  }
  const vectorOf = (eventId: string) =>
    production.proxy?.assignments?.find((assignment) => assignment.productId === eventId)?.vector;
  const { [START]: targetStart, [CATEGORY]: targetCategory } = vectorOf(productId) ?? {};

  const toMove: TokenSurrogate[] = [];
  const toReplace: TokenSurrogate[] = [];
  for (const token of tokens) {
    if (token.meta?.exchangedTo) {
      const replacement = await this.warehousing.findToken({ tokenId: token.meta.exchangedTo });
      if (replacement && replacement.productId !== productId) {
        throw new Error(`Ticket ${token._id} was exchanged to another date`, {
          cause: 'TICKET_EXCHANGE_INVALID',
        });
      }
      if (!replacement) toReplace.push(token);
      continue;
    }
    const source = await findPerformanceParent(this.products, token.productId);
    const { [START]: start, [CATEGORY]: category } = vectorOf(token.productId) ?? {};
    if (source?._id !== production._id || category !== targetCategory || start === targetStart) {
      throw new Error(
        `Ticket ${token._id} is not for the same category on another date of the production`,
        { cause: 'TICKET_EXCHANGE_INVALID' },
      );
    }
    if (!token.userId || token.walletAddress) {
      throw new Error(`Ticket ${token._id} has been exported to a wallet`, {
        cause: 'TICKET_EXCHANGE_INVALID',
      });
    }
    if (isTicketCancelled(token))
      throw new Error(`Ticket ${token._id} has been cancelled`, { cause: 'TICKET_CANCELLED' });
    if (token.invalidatedDate)
      throw new Error(`Ticket ${token._id} has already been redeemed`, {
        cause: 'TICKET_ALREADY_REDEEMED',
      });
    toMove.push(token);
  }
  const seats = [...toMove, ...toReplace].reduce((sum, { quantity }) => sum + quantity, 0);
  const reservationId = generateTicketId();
  const available = seats
    ? await WarehousingDirector.reserveTokens(
        { product: target, orderId: reservationId, quantity: seats },
        { modules: this },
      )
    : null;
  if (available !== null && seats > available) {
    throw new Error(`Not enough tickets left for event ${productId}`, { cause: 'TICKET_SOLD_OUT' });
  }

  try {
    for (const token of toMove) {
      const exchangedTo = generateTicketId();
      const cancelled = await cancelAndInvalidateTicket(this, token._id, {
        onlyValid: true,
        meta: { exchangedTo },
      });
      if (!cancelled)
        throw new Error(`Ticket ${token._id} has already been redeemed`, {
          cause: 'TICKET_ALREADY_REDEEMED',
        });
      await emitTicketingEvent(TicketingEventTypes.TICKET_CANCELLED, { token: cancelled });
      toReplace.push(cancelled);
    }
  } catch (error) {
    await WarehousingDirector.releaseTokenReservations({ orderId: reservationId }, { modules: this });
    throw error;
  }
  await WarehousingDirector.sellTokens({ product: target, orderId: reservationId }, { modules: this });

  for (const token of toReplace) {
    const exchangedTo = token.meta?.exchangedTo;
    const meta = Object.fromEntries(
      Object.entries(token.meta ?? {}).filter(([key]) => !EXCHANGE_CLEARED_META.includes(key)),
    );
    const offset = (await findTicketIssuerSettings(this, token))?.serialOffset ?? 0;
    const [tokenSerialNumber] = await passes.reserveTicketSerials(productId, 1, { offset });
    await this.warehousing.createTokens([
      {
        _id: exchangedTo,
        userId: token.userId,
        productId,
        orderPositionId: token.orderPositionId,
        warehousingProviderId: token.warehousingProviderId,
        quantity: token.quantity,
        tokenSerialNumber,
        meta: { ...meta, exchangedFrom: token._id },
      },
    ]);
    await emitTicketingEvent(TicketingEventTypes.TICKET_EXCHANGED, {
      tokenId: token._id,
      newTokenId: exchangedTo,
      fromProductId: token.productId,
      toProductId: productId,
    });
  }

  const replacementIds = (await this.warehousing.findTokens({ _id: { $in: tokenIds } })).map(
    ({ meta }) => meta?.exchangedTo,
  );
  return this.warehousing.findTokens({ _id: { $in: replacementIds } });
}

export default {
  ticketing: {
    cancelTicketsForProduct,
    cancelTicketPerformance,
    cancelTicketWithDiscount,
    exchangeTickets,
    ...productionServices.ticketing,
    ...renderServices.ticketing,
  },
};

export interface TicketingServices {
  ticketing: TicketProductionServices['ticketing'] &
    TicketRenderServices['ticketing'] & {
      cancelTicketsForProduct: Bound<typeof cancelTicketsForProduct>;
      cancelTicketPerformance: Bound<typeof cancelTicketPerformance>;
      cancelTicketWithDiscount: Bound<typeof cancelTicketWithDiscount>;
      exchangeTickets: Bound<typeof exchangeTickets>;
    };
}
