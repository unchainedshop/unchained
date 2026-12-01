import type { UnchainedCore } from '@unchainedshop/core';
import {
  type Order,
  type OrderPayment,
  OrderPaymentStatus,
  OrderStatus,
} from '@unchainedshop/core-orders';
import { orderTotal, type OrderTotal } from './order-total.ts';

export const checkoutOrRelease = async (
  {
    orderPayment,
    transactionId,
    paymentContext,
    paysTotal,
    release,
  }: {
    orderPayment: OrderPayment;
    transactionId: string;
    paymentContext: Record<string, unknown>;
    paysTotal: (total: OrderTotal) => boolean;
    release: () => Promise<unknown>;
  },
  { modules, services }: UnchainedCore,
) => {
  let order: Order | null;
  let failure: Error | undefined;
  try {
    order = await services.orders.checkoutOrder(orderPayment.orderId, {
      expectedPaymentId: orderPayment._id,
      paymentContext,
    });
    if (order?.status === OrderStatus.PENDING) {
      order = await services.orders.processOrder(order, { paymentContext });
    }
  } catch (error) {
    failure = error;
    order = await modules.orders.findOrder({ orderId: orderPayment.orderId });
  }
  if (!order) throw failure ?? new Error(`Order with id ${orderPayment.orderId} not found`);

  const isItsPayment = order.paymentId === orderPayment._id;
  if (modules.orders.isCart(order)) {
    const cartCanStillBePaidWithIt = isItsPayment && paysTotal(await orderTotal(order, modules));
    if (failure && failure.name !== 'ProductSoldOutError' && cartCanStillBePaidWithIt) throw failure;
  } else if (isItsPayment) {
    const payment = await modules.orders.payments.findOrderPayment({ orderPaymentId: orderPayment._id });
    const isPaid = payment?.status === OrderPaymentStatus.PAID;
    const paidWithIt = isPaid && payment.transactionId === transactionId;
    const confirmedWithoutPayment =
      !isPaid && (order.status === OrderStatus.CONFIRMED || order.status === OrderStatus.FULFILLED);
    if (paidWithIt || confirmedWithoutPayment) {
      if (failure) throw failure;
      return { order };
    }
  }

  await release();
  return { releasedBecause: failure?.message ?? `it did not pay order ${order._id}` };
};
