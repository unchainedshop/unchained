import type { mongodb } from '@unchainedshop/mongodb';
import type { TokenReservations } from '../db/TokenReservationsCollection.ts';
import { warehousingSettings } from '../warehousing-settings.ts';

const isActive = { $or: [{ $eq: ['$$this.expires', null] }, { $gt: ['$$this.expires', '$$NOW'] }] };
const activeReservations = { $filter: { input: { $ifNull: ['$reservations', []] }, cond: isActive } };
const isOrder = (orderId: string) => ({ $eq: ['$$this.orderId', { $literal: orderId }] });
const reservationOf = (orderId: string) => ({
  $first: { $filter: { input: '$reservations', cond: isOrder(orderId) } },
});

export const configureTokenReservations = (TokenReservations: mongodb.Collection<TokenReservations>) => {
  const capacityOf = async ({
    productId,
    orderId,
    supply,
  }: {
    productId: string;
    orderId?: string;
    supply?: number | null;
  }) => {
    if (!supply || !(supply > 0)) return null;
    const protectedQuantity = await warehousingSettings.getProtectedQuantity({ productId, orderId });
    if (!Number.isSafeInteger(protectedQuantity) || protectedQuantity < 0) {
      throw new Error('getProtectedQuantity must return a non-negative integer');
    }
    return supply - protectedQuantity;
  };

  const countReservedTokens = async (productId: string): Promise<number> => {
    const [result] = await TokenReservations.aggregate<{ reserved: number }>([
      { $match: { _id: productId } },
      {
        $project: {
          reserved: {
            $add: [
              { $ifNull: ['$sold', 0] },
              { $let: { vars: { active: activeReservations }, in: { $sum: '$$active.quantity' } } },
            ],
          },
        },
      },
    ]).toArray();
    return result?.reserved ?? 0;
  };

  return {
    countReservedTokens,

    countAvailableTokens: async ({
      productId,
      supply,
    }: {
      productId: string;
      supply?: number | null;
    }) => {
      const capacity = await capacityOf({ productId, supply });
      if (capacity === null) return null;
      return Math.max(0, capacity - (await countReservedTokens(productId)));
    },

    reserveTokens: async ({
      productId,
      orderId,
      quantity,
      supply,
      renew,
      expires,
    }: {
      productId: string;
      orderId: string;
      quantity: number;
      supply?: number | null;
      renew?: boolean;
      expires?: null;
    }): Promise<number | null> => {
      const capacity = await capacityOf({ productId, orderId, supply });
      const window = new Date(Date.now() + warehousingSettings.reservationExpiresInMinutes * 60000);
      const reservation = {
        orderId: { $literal: orderId },
        quantity,
        expires: expires === null ? null : renew ? window : { $ifNull: ['$$own.expires', window] },
      };
      const fits = capacity === null || {
        $or: [
          { $lte: [quantity, { $ifNull: ['$$own.quantity', 0] }] },
          { $lte: [{ $add: ['$sold', { $sum: '$$others.quantity' }, quantity] }, capacity] },
        ],
      };
      const { sold, reservations } = (await TokenReservations.findOneAndUpdate(
        { _id: productId },
        [
          { $set: { sold: { $ifNull: ['$sold', 0] }, reservations: activeReservations } },
          {
            $set: {
              reservations: {
                $let: {
                  vars: {
                    own: reservationOf(orderId),
                    others: { $filter: { input: '$reservations', cond: { $not: [isOrder(orderId)] } } },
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
      if (capacity === null) return null;
      const reservedByOthers = reservations
        .filter((other) => other.orderId !== orderId)
        .reduce((sum, other) => sum + other.quantity, 0);
      return capacity - sold - reservedByOthers;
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

    sellTokens: async ({
      productId,
      orderId,
      quantity,
    }: {
      productId: string;
      orderId: string;
      quantity: number;
    }) => {
      await TokenReservations.updateOne(
        { _id: productId },
        { $inc: { sold: quantity }, $pull: { reservations: { orderId } } },
        { upsert: true },
      );
    },

    restockTokens: async ({ productId, quantity }: { productId: string; quantity: number }) => {
      await TokenReservations.updateOne({ _id: productId }, { $inc: { sold: -quantity } });
    },
  };
};
