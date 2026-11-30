import type { MigrationRepository } from '@unchainedshop/mongodb';
import { TokenReservationsCollection } from '../db/TokenReservationsCollection.ts';

export default function countTokenReservations(repository: MigrationRepository) {
  repository?.register({
    id: 20261130120000,
    name: 'Count the sold tokens and reserve the tokens of pending orders',
    up: async () => {
      const { db } = repository;
      const TokenReservations = await TokenReservationsCollection(db);
      const sales = await db
        .collection('token_surrogates')
        .aggregate<{ _id: string; sold: number }>([
          { $match: { 'meta.cancelled': { $ne: true } } },
          { $group: { _id: '$productId', sold: { $sum: '$quantity' } } },
        ])
        .toArray();
      const pendingOrders = await db
        .collection('orders')
        .aggregate<{ _id: { productId: string; orderId: string }; quantity: number }>([
          { $match: { status: 'PENDING' } },
          {
            $lookup: {
              from: 'order_positions',
              localField: '_id',
              foreignField: 'orderId',
              as: 'position',
            },
          },
          { $unwind: '$position' },
          {
            $lookup: {
              from: 'products',
              localField: 'position.productId',
              foreignField: '_id',
              as: 'product',
            },
          },
          { $match: { 'product.type': 'TOKENIZED_PRODUCT', 'position.quantity': { $gt: 0 } } },
          {
            $group: {
              _id: { productId: '$position.productId', orderId: '$_id' },
              quantity: { $sum: '$position.quantity' },
            },
          },
        ])
        .toArray();
      const updated = new Date();
      const operations = [
        ...sales.map(({ _id, sold }) => ({
          updateOne: { filter: { _id }, update: { $set: { sold } }, upsert: true },
        })),
        ...pendingOrders.map(({ _id: { productId, orderId }, quantity }) => ({
          updateOne: {
            filter: { _id: productId },
            update: {
              $push: { reservations: { orderId, quantity, expires: null, updated } },
              $setOnInsert: { sold: 0 },
            },
            upsert: true,
          },
        })),
      ];
      if (operations.length) await TokenReservations.bulkWrite(operations);
    },
  });
}
