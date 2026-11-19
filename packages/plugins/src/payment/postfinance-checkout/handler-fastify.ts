import type { Context } from '@unchainedshop/api';
import { createLogger } from '@unchainedshop/logger';
import type { WebhookData } from './types.ts';
import { getTransaction, getTransactionCompletion } from './api.ts';
import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

const logger = createLogger('unchained:postfinance-checkout:handler');

export const postfinanceCheckoutHandler: RouteHandlerMethod = async (
  req: FastifyRequest & {
    unchainedContext: Context;
  },
  reply,
) => {
  const context = req.unchainedContext as Context;
  const { services, modules } = context;
  const data = req.body as WebhookData;
  if (data.listenerEntityTechnicalName === 'TransactionCompletion') {
    try {
      const transactionCompletion = await getTransactionCompletion(data.entityId as unknown as string);
      const transaction = await getTransaction(
        transactionCompletion ? (transactionCompletion as any).linkedTransaction : data.entityId,
      );
      const { orderPaymentId } = transaction.metaData as { orderPaymentId: string };
      const orderPayment = await modules.orders.payments.findOrderPayment({
        orderPaymentId,
      });
      if (!orderPayment) throw new Error('Order Payment not found');

      const order = await services.orders.checkoutOrder(orderPayment.orderId, {
        expectedPaymentId: orderPayment._id,
        paymentContext: {
          transactionId: transaction.id,
        },
      });

      if (!order) throw new Error(`Order with id ${orderPayment.orderId} not found`);

      logger.info(
        `Transaction ${transaction.id} marked order payment ID ${transaction.metaData?.orderPaymentId} as paid`,
      );
      reply.status(200);
      return reply.send({ success: true, orderNumber: order.orderNumber });
    } catch (e) {
      logger.error(e);
      reply.status(500);
      return reply.send({ success: false, name: e.name, code: e.code, message: e.message });
    }
  } else {
    logger.error(`Received unknown listenerEntityTechnicalName ${data.listenerEntityTechnicalName}`);
    reply.status(404);
    return reply.send();
  }
};
