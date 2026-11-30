import { type mongodb, buildDbIndexes } from '@unchainedshop/mongodb';

export interface TokenReservation {
  orderId: string;
  quantity: number;
  expires: Date | null;
  updated: Date;
}

export interface TokenReservations {
  _id: string;
  supply?: number | null;
  sold: number;
  reservations: TokenReservation[];
}

export const TokenReservationsCollection = async (db: mongodb.Db) => {
  const TokenReservations = db.collection<TokenReservations>('token_reservations');
  await buildDbIndexes<TokenReservations>(TokenReservations, [
    { index: { 'reservations.orderId': 1 } as any },
  ]);
  return TokenReservations;
};
