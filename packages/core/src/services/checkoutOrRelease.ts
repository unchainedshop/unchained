import {
  type Order,
  type OrderPayment,
  OrderPaymentStatus,
  OrderStatus,
} from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { PaymentDirector } from '../directors/index.ts';
import { checkoutOrderService } from './checkoutOrder.ts';
import { processOrderUnderLockService } from './processOrder.ts';

export async function checkoutOrReleaseService(
  this: Modules,
  orderPayment: OrderPayment,
  {
    transactionId,
    paymentContext,
    paysOrder,
  }: {
    transactionId: string;
    paymentContext: Record<string, unknown>;
    paysOrder: (order: Order) => Promise<boolean>;
  },
) {
  let failure: Error | undefined;
  try {
    const checkedOut = await checkoutOrderService.call(this, orderPayment.orderId, {
      expectedPaymentId: orderPayment._id,
      paymentContext,
    });
    if (checkedOut?.status === OrderStatus.PENDING) {
      await processOrderUnderLockService.call(this, checkedOut, { paymentContext });
    }
  } catch (error) {
    failure = error;
  }

  await using lock = await this.orders.acquireLock(orderPayment.orderId, 'checkout');
  const order = await this.orders.findOrder({ orderId: orderPayment.orderId });
  if (!order) throw failure ?? new Error(`Order with id ${orderPayment.orderId} not found`);

  const payment = await this.orders.payments.findOrderPayment({ orderPaymentId: orderPayment._id });
  const isPaid = payment?.status === OrderPaymentStatus.PAID;
  const isItsPayment = order.paymentId === orderPayment._id;
  const paidWithIt = isPaid && String(payment.transactionId) === transactionId;
  const confirmedWithoutPayment =
    isItsPayment &&
    !isPaid &&
    (order.status === OrderStatus.CONFIRMED || order.status === OrderStatus.FULFILLED);
  if (paidWithIt || confirmedWithoutPayment) {
    if (failure) throw failure;
    return { order };
  }
  const waitsForIt = isItsPayment && (this.orders.isCart(order) || order.status === OrderStatus.PENDING);
  if (failure && waitsForIt && failure.name !== 'ProductSoldOutError' && (await paysOrder(order))) {
    throw failure;
  }

  const paymentProvider = await this.payment.paymentProviders.findProvider({
    paymentProviderId: orderPayment.paymentProviderId,
  });
  if (!paymentProvider) {
    throw createServiceError(
      'PaymentProviderNotFoundError',
      `Payment provider not found: ${orderPayment.paymentProviderId}`,
    );
  }
  const actions = await PaymentDirector.actions(
    paymentProvider,
    { orderPayment: { ...orderPayment, transactionId } },
    { modules: this },
  );
  await actions.cancel();
  return { releasedBecause: failure?.message ?? `it did not pay order ${order._id}` };
}
