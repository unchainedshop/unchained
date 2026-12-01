import { OrderStatus } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { WarehousingDirector } from '../directors/index.ts';

export async function reconcileTokenReservationsService(this: Modules) {
  const unchangedSince = new Date(Date.now() - 60_000);
  for (const holds of WarehousingDirector.tokenHolds({ modules: this })) {
    const reservations = await holds.findTokenReservations({ expires: null });
    for (const orderId of new Set(reservations.map((reservation) => reservation.orderId))) {
      const order = await this.orders.findOrder({ orderId });
      if (!order || order.status === OrderStatus.REJECTED) {
        await holds.releaseTokenReservations(orderId);
      } else if (this.orders.isCart(order)) {
        await holds.expireTokenReservations(orderId, { unchangedSince });
      } else if (order.status !== OrderStatus.PENDING) {
        for (const { productId } of reservations.filter(
          (reservation) => reservation.orderId === orderId,
        )) {
          await holds.sellTokens({ productId, orderId });
        }
      }
    }
  }
}
