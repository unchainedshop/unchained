import { createLogger } from '@unchainedshop/logger';
import type { UnchainedCore } from '@unchainedshop/core';
import type { WebhookData } from './types.ts';
import { getTransaction, getTransactionCompletion } from './api.ts';
import { TransactionState } from './api-types.ts';
import { orderIsPaid } from './utils.ts';
import { orderTotal } from '../order-total.ts';

const logger = createLogger('unchained:postfinance-checkout');

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const transactionIdOf = async ({ listenerEntityTechnicalName, entityId }: WebhookData) => {
  if (listenerEntityTechnicalName === 'Transaction') return entityId;
  if (listenerEntityTechnicalName === 'TransactionCompletion') {
    return (await getTransactionCompletion(entityId as unknown as string))?.linkedTransaction;
  }
  return undefined;
};

export async function postfinanceCheckoutWebhookHandler(
  request: Request,
  context: UnchainedCore,
): Promise<Response> {
  try {
    const { services, modules } = context;
    const data = (await request.json()) as WebhookData;

    const linkedTransactionId = await transactionIdOf(data);
    if (!linkedTransactionId) {
      logger.error(`Received unknown listenerEntityTechnicalName ${data.listenerEntityTechnicalName}`);
      return new Response(null, { status: 404 });
    }

    const transaction = await getTransaction(String(linkedTransactionId));
    const canPayAnOrder = (
      [TransactionState.AUTHORIZED, TransactionState.COMPLETED, TransactionState.FULFILL] as string[]
    ).includes(transaction.state);
    if (!canPayAnOrder) {
      return json({ ignored: true, message: `Unhandled transaction state: ${transaction.state}` });
    }

    const { orderPaymentId } = transaction.metaData as { orderPaymentId: string };
    const orderPayment = await modules.orders.payments.findOrderPayment({ orderPaymentId });
    if (!orderPayment) throw new Error('Order Payment not found');

    const transactionId = String(transaction.id);
    const { order, releasedBecause } = await services.orders.checkoutOrRelease(orderPayment, {
      transactionId,
      paymentContext: { transactionId },
      paysOrder: async (unpaidOrder) => orderIsPaid(await orderTotal(unpaidOrder, modules), transaction),
    });
    if (!order) {
      logger.warn(`payment released: ${releasedBecause}`, { orderPaymentId });
      return json({ message: `payment released: ${releasedBecause}` });
    }

    logger.info(`Transaction ${transactionId} checked out order payment ${orderPaymentId}`);
    return json({ orderNumber: order.orderNumber });
  } catch (error: any) {
    logger.error('Postfinance Checkout webhook error:', error);
    return json(
      { name: error.name, code: error.code, message: error.message },
      error?.name === 'OrderPaymentChangedError' ? 400 : 500,
    );
  }
}
