import type { Context } from '../../../context.ts';
import { OrderStatus } from '@unchainedshop/core-orders';
import { log } from '@unchainedshop/logger';
import {
  InvalidIdError,
  OrderNotFoundError,
  OrderWrongStatusError,
  OrderLockedError,
  OrderPaymentConfirmationError,
  mapServiceError,
} from '../../../errors.ts';

export default async function confirmOrder(
  root: never,
  params: {
    orderId: string;
    paymentContext?: any;
    deliveryContext?: any;
    comment?: string;
  },
  context: Context,
) {
  const { services, modules, userId } = context;
  const { orderId, ...transactionContext } = params;

  log('mutation confirmOrder', { orderId, userId });

  if (!orderId) throw new InvalidIdError({ orderId });

  const order = await modules.orders.findOrder({ orderId });
  if (!order) throw new OrderNotFoundError({ orderId });

  if (order.status !== OrderStatus.PENDING) {
    throw new OrderWrongStatusError({ status: order.status });
  }

  try {
    return await services.orders.confirmOrder(order, transactionContext);
  } catch (error) {
    throw error.cause === 'LOCKED'
      ? new OrderLockedError({ orderId })
      : mapServiceError(error, { OrderPaymentConfirmationError });
  }
}
