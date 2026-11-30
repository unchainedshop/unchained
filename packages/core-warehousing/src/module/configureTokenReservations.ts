import type { mongodb } from '@unchainedshop/mongodb';
import type { TokenReservation, TokenReservations } from '../db/TokenReservationsCollection.ts';
import { warehousingSettings } from '../warehousing-settings.ts';

const isActive = { $or: [{ $eq: ['$$this.expires', null] }, { $gt: ['$$this.expires', '$$NOW'] }] };
const activeReservations = { $filter: { input: { $ifNull: ['$reservations', []] }, cond: isActive } };
const isOrder = (orderId: string) => ({ $eq: ['$$this.orderId', { $literal: orderId }] });
const reservationOf = (orderId: string) => ({
  $first: { $filter: { input: '$reservations', cond: isOrder(orderId) } },
});
const otherReservations = (orderId: string) => ({
  $filter: { input: '$reservations', cond: { $not: [isOrder(orderId)] } },
});

const limitOf = (supply?: number | null) => (supply && supply > 0 ? supply : null);
const lowestLimit = (...supplies: (number | null | undefined)[]) => {
  const limits = supplies.map(limitOf).filter((limit) => limit !== null);
  return limits.length ? Math.min(...limits) : null;
};
const storedLimit = { $cond: [{ $gt: ['$supply', 0] }, '$supply', null] };
const cartWindow = () => new Date(Date.now() + warehousingSettings.reservationExpiresInMinutes * 60000);

export const configureTokenReservations = (TokenReservations: mongodb.Collection<TokenReservations>) => {
  const protectedQuantityOf = async (input: { productId: string; orderId?: string }) => {
    const protectedQuantity = await warehousingSettings.getProtectedQuantity(input);
    if (!Number.isSafeInteger(protectedQuantity) || protectedQuantity < 0) {
      throw new Error('getProtectedQuantity must return a non-negative integer');
    }
    return protectedQuantity;
  };

  const readStock = async (productId: string) => {
    const [stock] = await TokenReservations.aggregate<{ supply?: number | null; reserved: number }>([
      { $match: { _id: productId } },
      {
        $project: {
          supply: 1,
          reserved: {
            $add: [
              { $ifNull: ['$sold', 0] },
              { $let: { vars: { active: activeReservations }, in: { $sum: '$$active.quantity' } } },
            ],
          },
        },
      },
    ]).toArray();
    return stock ?? { reserved: 0 };
  };

  return {
    countReservedTokens: async (productId: string) => (await readStock(productId)).reserved,

    countAvailableTokens: async ({
      productId,
      supply,
    }: {
      productId: string;
      supply?: number | null;
    }) => {
      const stock = await readStock(productId);
      const limit = lowestLimit(supply, stock.supply);
      if (limit === null) return null;
      return Math.max(0, limit - (await protectedQuantityOf({ productId })) - stock.reserved);
    },

    findTokenReservations: async ({ orderId, expires }: { orderId?: string; expires?: null }) => {
      const entry = { ...(orderId !== undefined && { orderId }), ...(expires === null && { expires }) };
      return TokenReservations.aggregate<TokenReservation & { productId: string }>([
        { $match: { reservations: { $elemMatch: entry } } },
        { $unwind: '$reservations' },
        { $replaceWith: { $mergeObjects: ['$reservations', { productId: '$_id' }] } },
        {
          $match: {
            ...entry,
            $expr: { $or: [{ $eq: ['$expires', null] }, { $gt: ['$expires', '$$NOW'] }] },
          },
        },
      ]).toArray();
    },

    setTokenSupply: async (productId: string, supply?: number | null) => {
      const limit = limitOf(supply);
      const fits = limit === null || {
        $lte: [{ $add: ['$sold', { $sum: '$reservations.quantity' }] }, limit],
      };
      const stock = (await TokenReservations.findOneAndUpdate(
        { _id: productId },
        [
          { $set: { sold: { $ifNull: ['$sold', 0] }, reservations: activeReservations } },
          { $set: { supply: { $cond: [fits, limit, '$supply'] } } },
        ],
        { upsert: true, returnDocument: 'after' },
      )) as TokenReservations;
      return (stock.supply ?? null) === limit;
    },

    reserveTokens: async ({
      productId,
      orderId,
      quantity,
      supply,
      expires,
    }: {
      productId: string;
      orderId: string;
      quantity: number;
      supply?: number | null;
      expires?: Date | null;
    }): Promise<number | null> => {
      const protectedQuantity = await protectedQuantityOf({ productId, orderId });
      const reservation = {
        orderId: { $literal: orderId },
        quantity,
        expires: expires === undefined ? { $ifNull: ['$$own.expires', cartWindow()] } : expires,
        updated: '$$NOW',
      };
      const fits = {
        $or: [
          { $lte: [quantity, { $ifNull: ['$$own.quantity', 0] }] },
          { $eq: ['$$limit', null] },
          {
            $lte: [
              { $add: ['$sold', { $sum: '$$others.quantity' }, quantity] },
              { $subtract: ['$$limit', protectedQuantity] },
            ],
          },
        ],
      };
      const stock = (await TokenReservations.findOneAndUpdate(
        { _id: productId },
        [
          { $set: { sold: { $ifNull: ['$sold', 0] }, reservations: activeReservations } },
          {
            $set: {
              reservations: {
                $let: {
                  vars: {
                    own: reservationOf(orderId),
                    others: otherReservations(orderId),
                    limit: { $min: [limitOf(supply), storedLimit] },
                  },
                  in: {
                    $cond: [
                      fits,
                      { $concatArrays: ['$$others', quantity > 0 ? [reservation] : []] },
                      '$reservations',
                    ],
                  },
                },
              },
            },
          },
        ],
        { upsert: true, returnDocument: 'after' },
      )) as TokenReservations;
      const limit = lowestLimit(supply, stock.supply);
      if (limit === null) return null;
      const reservedByOthers = stock.reservations
        .filter((other) => other.orderId !== orderId)
        .reduce((sum, other) => sum + other.quantity, 0);
      return limit - protectedQuantity - stock.sold - reservedByOthers;
    },

    expireTokenReservations: async (orderId: string, { unchangedSince }: { unchangedSince: Date }) => {
      const frozen = { orderId, expires: null, updated: { $lt: unchangedSince } };
      await TokenReservations.updateMany(
        { reservations: { $elemMatch: frozen } },
        {
          $set: {
            'reservations.$[frozen].expires': cartWindow(),
            'reservations.$[frozen].updated': new Date(),
          },
        },
        {
          arrayFilters: [
            {
              'frozen.orderId': orderId,
              'frozen.expires': null,
              'frozen.updated': { $lt: unchangedSince },
            },
          ],
        },
      );
    },

    releaseTokenReservations: async (orderId: string, keep: Record<string, number> = {}) => {
      const products = await TokenReservations.find(
        { 'reservations.orderId': orderId },
        { projection: { _id: 1 } },
      ).toArray();
      await Promise.all(
        products.map(({ _id: productId }) => {
          const quantity = keep[productId] ?? 0;
          return TokenReservations.updateOne(
            { _id: productId, reservations: { $elemMatch: { orderId, quantity: { $gt: quantity } } } },
            quantity > 0
              ? { $set: { 'reservations.$.quantity': quantity } }
              : { $pull: { reservations: { orderId } } },
          );
        }),
      );
    },

    transferTokenReservations: async (fromOrderId: string, toOrderId: string) => {
      const merged = {
        orderId: { $literal: toOrderId },
        quantity: { $add: [{ $ifNull: ['$$from.quantity', 0] }, { $ifNull: ['$$to.quantity', 0] }] },
        expires: { $min: ['$$from.expires', '$$to.expires'] },
        updated: '$$NOW',
      };
      const untouched = {
        $filter: {
          input: '$reservations',
          cond: { $not: [{ $in: ['$$this.orderId', { $literal: [fromOrderId, toOrderId] }] }] },
        },
      };
      await TokenReservations.updateMany({ 'reservations.orderId': fromOrderId }, [
        { $set: { reservations: activeReservations } },
        {
          $set: {
            reservations: {
              $let: {
                vars: { from: reservationOf(fromOrderId), to: reservationOf(toOrderId) },
                in: {
                  $concatArrays: [
                    untouched,
                    { $filter: { input: [merged], cond: { $gt: ['$$this.quantity', 0] } } },
                  ],
                },
              },
            },
          },
        },
      ]);
    },

    sellTokens: async ({ productId, orderId }: { productId: string; orderId: string }) => {
      await TokenReservations.updateOne({ _id: productId, 'reservations.orderId': orderId }, [
        {
          $set: {
            sold: {
              $add: [
                { $ifNull: ['$sold', 0] },
                { $let: { vars: { own: reservationOf(orderId) }, in: '$$own.quantity' } },
              ],
            },
            reservations: otherReservations(orderId),
          },
        },
      ]);
    },

    restockTokens: async ({ productId, quantity }: { productId: string; quantity: number }) => {
      await TokenReservations.updateOne({ _id: productId }, { $inc: { sold: -quantity } });
    },
  };
};
