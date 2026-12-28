import { OrderDeliveryStatus } from '@unchainedshop/core-orders';
import type { Context } from '../../../../context.ts';
import {
  OrderNotFoundError,
  OrderWrongDeliveryStatusError,
  OrderWrongStatusError,
  OrderDeliveryNotFoundError,
  mapOrderTransitionError,
} from '../../../../errors.ts';
import { getNormalizedOrderDetails } from '../../../utils/getNormalizedOrderDetails.ts';
import type { Params } from '../schemas.ts';

export default async function deliverOrder(context: Context, params: Params<'DELIVER_ORDER'>) {
  const { modules, services } = context;
  const { orderId } = params;
  const order = await modules.orders.findOrder({ orderId });
  if (!order) throw new OrderNotFoundError({ orderId });

  if (modules.orders.isCart(order)) {
    throw new OrderWrongStatusError({ status: order.status });
  }

  const orderDelivery =
    order.deliveryId &&
    (await modules.orders.deliveries.findDelivery({
      orderDeliveryId: order.deliveryId,
    }));

  if (!orderDelivery) throw new OrderDeliveryNotFoundError({ orderDeliveryId: order.deliveryId });

  const status = modules.orders.deliveries.normalizedStatus(orderDelivery);
  if (status !== OrderDeliveryStatus.OPEN && status !== OrderDeliveryStatus.FAILED && order.confirmed) {
    throw new OrderWrongDeliveryStatusError({
      status: orderDelivery.status,
    });
  }

  try {
    await services.orders.deliverOrder(order);
  } catch (error) {
    throw mapOrderTransitionError(error, orderId);
  }
  return { order: await getNormalizedOrderDetails({ orderId }, context) };
}
