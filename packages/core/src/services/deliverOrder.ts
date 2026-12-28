import { type Order, OrderDeliveryStatus } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { DeliveryDirector } from '../directors/index.ts';
import { createServiceError } from '../errors.ts';
import { processOrderUnderLocks } from './processOrder.ts';

export async function deliverOrderService(this: Modules, order: Order) {
  return await processOrderUnderLocks.call(this, order, {}, async (lockedOrder: Order) => {
    const delivery = await this.orders.deliveries.findDelivery({
      orderDeliveryId: lockedOrder.deliveryId!,
    });
    if (!delivery) return;
    if (this.orders.deliveries.normalizedStatus(delivery) !== OrderDeliveryStatus.FAILED) {
      await this.orders.deliveries.markAsDelivered(delivery);
      return;
    }
    try {
      await DeliveryDirector.sendOrderDelivery(lockedOrder, {}, { modules: this });
    } catch (error) {
      throw createServiceError('OrderDeliveryFailedError', error.message, {
        detailMessage: error.message,
      });
    }
  });
}
