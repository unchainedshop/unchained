import { createLogger } from '@unchainedshop/logger';
import type { UnchainedCore } from '@unchainedshop/core';
import { timingSafeStringEqual } from '@unchainedshop/utils';
import { mongodb } from '@unchainedshop/mongodb';
import { buildSignature } from './buildSignature.ts';
import { createSaferpayClient } from './api/index.ts';
import type { SaferpayTransactionsModule } from './module.ts';
import { isoMinorUnits, orderTotal } from '../order-total.ts';

const logger = createLogger('unchained:saferpay');

export async function saferpayWebhookHandler(
  request: Request,
  context: UnchainedCore,
): Promise<Response> {
  try {
    const { modules, services } = context;

    // Parse query parameters from URL
    const url = new URL(request.url);
    const orderPaymentId = url.searchParams.get('orderPaymentId');
    const signature = url.searchParams.get('signature');
    const transactionId = url.searchParams.get('transactionId');

    const isValidRequest =
      typeof orderPaymentId === 'string' &&
      typeof signature === 'string' &&
      typeof transactionId === 'string' &&
      orderPaymentId &&
      transactionId &&
      signature;

    if (!isValidRequest) {
      logger.warn('Missing required query parameters');
      return new Response(null, { status: 404 });
    }

    logger.info(`Checkout with orderPaymentId: ${orderPaymentId}`);

    const orderPayment = await modules.orders.payments.findOrderPayment({
      orderPaymentId,
    });

    if (!orderPayment) {
      throw new Error(`Order payment not found with orderPaymentId: ${orderPaymentId}`);
    }

    const correctSignature = await buildSignature(transactionId, orderPaymentId);

    // Use timing-safe comparison to prevent signature timing attacks
    if (!(await timingSafeStringEqual(correctSignature, signature))) {
      throw new Error('Invalid signature');
    }

    const { order, releasedBecause } = await services.orders.checkoutOrRelease(orderPayment, {
      transactionId,
      paymentContext: { transactionId },
      paysOrder: async (unpaidOrder) => {
        const saferpayTransaction = await (
          modules as typeof modules & SaferpayTransactionsModule
        ).saferpayTransactions.findTransactionById(mongodb.ObjectId.createFromHexString(transactionId));
        if (!saferpayTransaction?.token) return false;
        const { Transaction } = await createSaferpayClient().paymentPageAssert(orderPayment, {
          Token: saferpayTransaction.token,
        });
        const total = await orderTotal(unpaidOrder, modules);
        return (
          Transaction?.Amount.Value === String(isoMinorUnits(total)) &&
          Transaction?.Amount.CurrencyCode === total.currencyCode
        );
      },
    });
    if (!order) {
      logger.warn(`payment released: ${releasedBecause}`, { orderPaymentId });
      return new Response(
        JSON.stringify({ message: `payment released: ${releasedBecause}`, orderPaymentId }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    logger.info('Checkout successful', {
      orderPaymentId,
      orderId: order._id,
    });

    return new Response(
      JSON.stringify({
        message: 'checkout successful',
        orderPaymentId,
        orderId: order._id,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  } catch (error: any) {
    logger.error('Saferpay webhook error:', error);
    return new Response(
      JSON.stringify({
        message: error.message,
        name: error.name,
      }),
      {
        status: error?.name === 'OrderPaymentChangedError' ? 400 : 500,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }
}
