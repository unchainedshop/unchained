import { OrderStatus } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';

export async function reconcileTokenReservationsService(this: Modules) {
  const unchangedSince = new Date(Date.now() - 60_000);
  const reservations = await this.warehousing.findTokenReservations({ expires: null });
  for (const orderId of new Set(reservations.map((reservation) => reservation.orderId))) {
    const order = await this.orders.findOrder({ orderId });
    if (!order || order.status === OrderStatus.REJECTED) {
      await this.warehousing.releaseTokenReservations(orderId);
    } else if (this.orders.isCart(order)) {
      await this.warehousing.expireTokenReservations(orderId, { unchangedSince });
    } else if (order.status !== OrderStatus.PENDING) {
      for (const { productId } of reservations.filter(
        (reservation) => reservation.orderId === orderId,
      )) {
        await this.warehousing.sellTokens({ productId, orderId });
      }
    }
  }
}
