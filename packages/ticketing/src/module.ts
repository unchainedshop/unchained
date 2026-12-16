import { buffer } from 'node:stream/consumers';
import type { ModuleInput, mongodb } from '@unchainedshop/mongodb';
import { TokenSurrogateCollection } from '@unchainedshop/core-warehousing';
import { OrderPricingSheet, type UnchainedCore } from '@unchainedshop/core';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { sha256 } from '@unchainedshop/utils';

import { RendererTypes, getRenderer } from './template-registry.ts';
import { type DiscountCodeHandlers, createDefaultDiscountCodeHandlers } from './discount-codes.ts';
import { registerTicketingEvents } from './events.ts';
import { OrderDiscountsCollection, OrdersCollection, OrderStatus } from '@unchainedshop/core-orders';
import { configureRenderCache } from './render-cache.ts';
import { getTicketEventFingerprint, getTicketFingerprint } from './ticket-details.ts';
import { configureWalletPasses } from './wallet-passes.ts';
import migrateWalletPassRecords from './migrations/20261216170000-wallet-pass-records.ts';

export const TICKET_PDFS_FILE_DIRECTORY = 'ticket-pdfs';

export interface TicketingOptions {
  discountCode?: DiscountCodeHandlers;
  /** A new value renders every pass and tickets PDF again on its next download, e.g. for a new design. */
  rendererVersion?: string;
}

/** The last ticket serial handed out per product. */
interface TicketSerialCounter {
  _id: string;
  last: number;
  updated: Date;
}

const DUPLICATE_KEY_ERROR = 11000;

const notCancelled = { 'meta.cancelled': { $ne: true } };

const configurePasses = async ({ db, migrationRepository, options }: ModuleInput<TicketingOptions>) => {
  const discountCodeHandlers = options?.discountCode || createDefaultDiscountCodeHandlers();
  const TokenSurrogates = await TokenSurrogateCollection(db);
  const Orders = await OrdersCollection(db);
  const OrderDiscounts = await OrderDiscountsCollection(db);
  const TicketSerials = db.collection<TicketSerialCounter>('ticket_serials');

  registerTicketingEvents();
  migrateWalletPassRecords(migrationRepository);

  const versionedFingerprint = (...data: unknown[]) =>
    sha256(JSON.stringify([options?.rendererVersion ?? null, ...data]));
  const renderCache = await configureRenderCache(db);
  const walletPasses = await configureWalletPasses(db, { renderCache, versionedFingerprint });

  /** The tickets PDF of an order, rendered only when the order or one of its tickets changed since the cached one. */
  const loadTicketsPdf = async (
    { orderId, variant }: { orderId: string; variant?: string },
    unchainedAPI: UnchainedCore,
  ) => {
    const { modules } = unchainedAPI;
    const order = await modules.orders.findOrder({ orderId });
    const positions = await modules.orders.positions.findOrderPositions({ orderId });
    const tokens = positions.length
      ? await modules.warehousing.findTokens(
          { orderPositionId: { $in: positions.map(({ _id }) => _id) } },
          { sort: { _id: 1 } },
        )
      : [];
    const eventFingerprints = new Map<string, ReturnType<typeof getTicketEventFingerprint>>();
    const ticketFingerprints = await Promise.all(
      tokens.map((token) => {
        if (!eventFingerprints.has(token.productId)) {
          eventFingerprints.set(
            token.productId,
            getTicketEventFingerprint(token.productId, unchainedAPI),
          );
        }
        return getTicketFingerprint(token, unchainedAPI, eventFingerprints.get(token.productId));
      }),
    );
    return renderCache(
      {
        directoryName: TICKET_PDFS_FILE_DIRECTORY,
        cacheKey: `${orderId}:${variant ?? ''}`,
        fingerprint: await versionedFingerprint(variant ?? null, order?.updated, ticketFingerprints),
        extension: 'pdf',
        mimetype: 'application/pdf',
      },
      async () => buffer(await getRenderer(RendererTypes.ORDER_PDF)({ orderId, variant }, unchainedAPI)),
      unchainedAPI,
    );
  };

  const buildMagicKey = async (orderId: string) => {
    const msgUint8 = new TextEncoder().encode([orderId, process.env.UNCHAINED_SECRET].join(''));
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    // Convert ArrayBuffer to hex string without using Buffer
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  /**
   * Marks a ticket cancelled unless it already is, else null. With `onlyValid` a redeemed ticket
   * returns null as well, so a scan that got there first wins.
   */
  const cancelTicket = async (
    tokenId: string,
    { onlyValid, meta = {} }: { onlyValid?: boolean; meta?: Record<string, unknown> } = {},
  ) => {
    return TokenSurrogates.findOneAndUpdate(
      { _id: tokenId, ...notCancelled, ...(onlyValid ? { invalidatedDate: null } : {}) },
      {
        $set: {
          ...Object.fromEntries(Object.entries(meta).map(([key, value]) => [`meta.${key}`, value])),
          'meta.cancelled': true,
          'meta.cancelledDate': new Date(),
        },
      },
      {
        returnDocument: 'after',
      },
    );
  };

  const isTicketCancelled = (token: TokenSurrogate) => {
    return Boolean(token.meta?.cancelled);
  };

  const sumQuantity = async (
    collection: mongodb.Collection<any>,
    pipeline: mongodb.Document[],
  ): Promise<number> => {
    const [result] = await collection
      .aggregate([...pipeline, { $group: { _id: null, quantity: { $sum: '$quantity' } } }])
      .toArray();
    return result?.quantity || 0;
  };

  /** Issued ticket units of a product (token quantities, not token documents). */
  const countIssuedTickets = async (
    productId: string,
    { skipCancelled }: { skipCancelled?: boolean } = {},
  ): Promise<number> => {
    return sumQuantity(TokenSurrogates, [
      { $match: { productId, ...(skipCancelled ? notCancelled : {}) } },
    ]);
  };

  const ticketAdmissions = async (productId: string) => {
    const units = { $ifNull: ['$quantity', 1] };
    const [totals] = await TokenSurrogates.aggregate<{
      tickets: number;
      active: number;
      redeemed: number;
      cancelled: number;
    }>([
      { $match: { productId } },
      {
        $group: {
          _id: null,
          tickets: { $sum: 1 },
          active: { $sum: { $cond: ['$meta.cancelled', 0, units] } },
          redeemed: {
            $sum: { $cond: [{ $and: ['$invalidatedDate', { $not: ['$meta.cancelled'] }] }, units, 0] },
          },
          cancelled: { $sum: { $cond: ['$meta.cancelled', units, 0] } },
        },
      },
    ]).toArray();
    return totals ?? { tickets: 0, active: 0, redeemed: 0, cancelled: 0 };
  };

  const findAttendees = async (productIds: string[], text: string, limit: number, offset: number) => {
    const selector: mongodb.Filter<TokenSurrogate> = { productId: { $in: productIds } };
    if (text.startsWith('#') && text.length > 1) {
      selector.tokenSerialNumber = text.slice(1);
    } else if (text && text !== '#') {
      const match = new RegExp(RegExp.escape(text), 'i');
      const buyers = await TokenSurrogates.aggregate<{ _id: string }>([
        { $match: selector },
        { $group: { _id: '$userId' } },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            pipeline: [{ $match: { 'profile.displayName': match } }, { $project: { _id: 1 } }],
            as: 'buyer',
          },
        },
        { $match: { 'buyer.0': { $exists: true } } },
        { $project: { _id: 1 } },
      ]).toArray();
      selector.$or = [
        { _id: match },
        { tokenSerialNumber: match },
        { 'meta.attendeeName': match },
        { userId: { $in: buyers.map(({ _id }) => _id) } },
      ];
    }
    const tickets = await TokenSurrogates.find(selector, {
      sort: { _id: 1 },
      skip: offset,
      limit: limit + 1,
    }).toArray();
    return { tickets: tickets.slice(0, limit), hasMore: tickets.length > limit };
  };

  const findHighestTicketSerial = async (productId: string): Promise<number | null> => {
    const [result] = await TokenSurrogates.aggregate([
      { $match: { productId } },
      {
        $group: {
          _id: null,
          highest: {
            $max: {
              $convert: { input: '$tokenSerialNumber', to: 'long', onError: null, onNull: null },
            },
          },
        },
      },
    ]).toArray();
    return result?.highest ?? null;
  };

  const seedTicketSerialCounter = async (productId: string, offset: number) => {
    const highestSerial = await findHighestTicketSerial(productId);
    const seed = Math.max(Number(highestSerial ?? offset), offset);
    try {
      await TicketSerials.updateOne(
        { _id: productId },
        { $max: { last: seed }, $set: { updated: new Date() } },
        { upsert: true },
      );
    } catch (error) {
      // Another reservation created the counter at the same time; $max never lowers it.
      if ((error as { code?: number })?.code !== DUPLICATE_KEY_ERROR) throw error;
      await TicketSerials.updateOne(
        { _id: productId },
        { $max: { last: seed }, $set: { updated: new Date() } },
      );
    }
  };

  /**
   * Hands out `count` consecutive ticket serials of a product, safe across concurrent checkouts.
   * The counter of a product starts after its highest numeric serial already issued, or after
   * `offset` if that is higher. Serials are unique and increasing, not necessarily gap-free.
   */
  const reserveTicketSerials = async (
    productId: string,
    count: number,
    { offset = 0 }: { offset?: number } = {},
  ): Promise<string[]> => {
    if (!(count > 0)) return [];
    const increment = () =>
      TicketSerials.findOneAndUpdate(
        { _id: productId },
        { $inc: { last: count }, $set: { updated: new Date() } },
        { returnDocument: 'after' },
      );
    let counter = await increment();
    if (!counter) {
      await seedTicketSerialCounter(productId, offset);
      counter = await increment();
    }
    if (!counter) {
      throw new Error(`Could not reserve ticket serials for product ${productId}`, {
        cause: 'TICKET_SERIALS_UNAVAILABLE',
      });
    }
    const first = counter.last - count + 1;
    return Array.from({ length: count }, (_, index) => String(first + index));
  };

  const discountCodeUsageBalance = async (
    discountCode: string,
    excludeOrderId?: string,
  ): Promise<number> => {
    const discounts = await OrderDiscounts.find({ code: discountCode }).toArray();
    const orderIds = [...new Set(discounts.map(({ orderId }) => orderId))].filter(
      (orderId): orderId is string => Boolean(orderId) && orderId !== excludeOrderId,
    );
    if (!orderIds.length) return 0;
    const orders = await Orders.find(
      {
        _id: { $in: orderIds },
        status: { $in: [null, OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.FULFILLED] },
      },
      { projection: { status: 1, currencyCode: 1, calculation: 1 } },
    ).toArray();
    const usage = orders.flatMap((order) =>
      discounts
        .filter(({ orderId }) => orderId === order._id)
        .map((discount) =>
          // Carts count the credit reserved at checkout, placed orders the discount they applied with its tax.
          order.status === null
            ? discount.reservation?.checkoutAmount || 0
            : Math.abs(
                OrderPricingSheet({
                  calculation: order.calculation,
                  currencyCode: order.currencyCode,
                }).discountPrices(discount._id)[0]?.amount ?? 0,
              ),
        ),
    );
    return Math.round(usage.reduce((total, amount) => total + amount, 0));
  };

  return {
    ...walletPasses,
    loadTicketsPdf,
    buildMagicKey,
    cancelTicket,
    isTicketCancelled,
    countIssuedTickets,
    ticketAdmissions,
    findAttendees,
    reserveTicketSerials,
    generateDiscountCode: discountCodeHandlers.generate,
    verifyDiscountCode: discountCodeHandlers.verify,
    discountCodeUsageBalance,
  };
};

export interface TicketingModule {
  passes: Awaited<ReturnType<typeof configurePasses>>;
}

export default {
  passes: {
    configure: configurePasses,
  },
};
