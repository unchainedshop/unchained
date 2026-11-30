import type StripeClient from 'stripe';
import { createLogger } from '@unchainedshop/logger';
import type { UnchainedCore } from '@unchainedshop/core';
import { OrderPaymentStatus, OrderStatus } from '@unchainedshop/core-orders';
import { releasePaymentIntent, stripe } from './stripe.ts';

const logger = createLogger('unchained:stripe:handler');

const releaseReasons: Record<string, string> = {
  ProductSoldOutError: 'sold out',
  ORDER_PAYMENT_CHANGED: 'the order payment changed',
  ORDER_TOTAL_CHANGED: 'the order total changed',
  ORDER_PAID_WITH_ANOTHER_PAYMENT: 'the order was paid with another payment',
  PAYMENT_NOT_ACCEPTED: 'the payment provider does not accept it',
};

export const WebhookEventTypes = {
  PAYMENT_INTENT_SUCCEEDED: 'payment_intent.succeeded',
  PAYMENT_INTENT_AMOUNT_CAPTURABLE_UPDATED: 'payment_intent.amount_capturable_updated',
  SETUP_INTENT_SUCCEEDED: 'setup_intent.succeeded',
} as const;

const supportedEventTypes = new Set<string>(Object.values(WebhookEventTypes));

const jsonResponse = (body: Record<string, unknown>, status = 200) => Response.json(body, { status });

const processWebhookEvent = async (
  event: StripeClient.Event,
  context: UnchainedCore,
  environment: string,
  stripeClient: StripeClient,
) => {
  if (!supportedEventTypes.has(event.type)) {
    logger.info('Unhandled Stripe webhook event type', { type: event.type });
    return jsonResponse({
      success: false,
      ignored: true,
      name: 'UNHANDLED_EVENT_TYPE',
      message: `Unhandled event type: ${event.type}. Supported types: ${[...supportedEventTypes].join(', ')}`,
    });
  }

  const eventObject = event.data.object as { metadata?: Record<string, string> };
  const eventEnvironment = eventObject.metadata?.environment || '';
  if (eventEnvironment !== environment) {
    logger.info('Unhandled Stripe webhook environment', {
      type: event.type,
      environment: eventEnvironment,
    });
    return jsonResponse({
      success: false,
      ignored: true,
      name: 'UNHANDLED_EVENT_ENVIRONMENT',
      message: `Unhandled event environment: ${eventEnvironment}. Supported environment: ${environment}`,
    });
  }

  const { modules, services } = context;

  if (event.type !== WebhookEventTypes.SETUP_INTENT_SUCCEEDED) {
    const paymentIntent = event.data.object as StripeClient.PaymentIntent;
    const orderPaymentId = paymentIntent.metadata?.orderPaymentId;
    if (!orderPaymentId) throw new Error('Stripe payment intent has no orderPaymentId metadata');

    const orderPayment = await modules.orders.payments.findOrderPayment({ orderPaymentId });
    if (!orderPayment) {
      throw new Error(`order payment not found with orderPaymentId: ${orderPaymentId}`);
    }
    await modules.orders.payments.logEvent(orderPaymentId, { id: event.id, type: event.type });
    const previousStatus = (await modules.orders.findOrder({ orderId: orderPayment.orderId }))?.status;

    const release = async (name: string) => {
      await releasePaymentIntent(paymentIntent, stripeClient);
      const message = `payment released, ${releaseReasons[name]}`;
      logger.warn(`Stripe ${message}`, { orderPaymentId });
      return jsonResponse({ success: false, name, message });
    };

    const paymentContext = { paymentIntentId: paymentIntent.id };
    let order;
    try {
      const checkedOutOrder = await services.orders.checkoutOrder(orderPayment.orderId, {
        expectedPaymentId: orderPayment._id,
        paymentContext,
      });
      order =
        checkedOutOrder?.status === OrderStatus.PENDING
          ? await services.orders.processOrder(checkedOutOrder, { paymentContext })
          : checkedOutOrder;
    } catch (error) {
      const name = [error?.name, error?.cause].find((key) => key in releaseReasons);
      if (!name) throw error;
      return release(name);
    }
    if (!order) throw new Error(`Order with id ${orderPayment.orderId} not found`);

    const { status: paymentStatus, transactionId } =
      (await modules.orders.payments.findOrderPayment({ orderPaymentId })) ?? {};
    if (
      paymentStatus === OrderPaymentStatus.PAID &&
      transactionId &&
      transactionId !== paymentIntent.id
    ) {
      return release('ORDER_PAID_WITH_ANOTHER_PAYMENT');
    }
    const processedWithIt = previousStatus === null || previousStatus === OrderStatus.PENDING;
    if (processedWithIt && paymentStatus !== OrderPaymentStatus.PAID) {
      return release('PAYMENT_NOT_ACCEPTED');
    }

    const message =
      order.status === previousStatus ? `order already ${order.status}` : `order ${order.status}`;
    logger.info(`Stripe webhook: ${message}`, { orderPaymentId, orderId: order._id, type: event.type });
    return jsonResponse({ success: true, message, orderId: order._id });
  }

  const setupIntent = event.data.object as StripeClient.SetupIntent;
  const { paymentProviderId, userId } = setupIntent.metadata || {};
  if (!paymentProviderId || !userId) {
    throw new Error('Stripe setup intent has no paymentProviderId or userId metadata');
  }

  const paymentCredentials = await services.orders.registerPaymentCredentials(paymentProviderId, {
    transactionContext: { setupIntentId: setupIntent.id },
    userId,
  });

  logger.info('Stripe webhook credential registration successful', {
    userId,
    paymentProviderId,
    paymentCredentialsId: paymentCredentials?._id,
    type: event.type,
  });
  return jsonResponse({
    success: true,
    message: 'payment credentials registration successful',
    paymentCredentialsId: paymentCredentials?._id,
  });
};

export const createStripeWebhookHandler =
  ({
    stripeClient,
    endpointSecret,
    environment,
  }: {
    stripeClient?: StripeClient;
    endpointSecret?: string;
    environment?: string;
  } = {}) =>
  async (request: Request, context: UnchainedCore): Promise<Response> => {
    const signature = request.headers.get('stripe-signature');
    if (!signature) {
      logger.warn('Stripe webhook signature header was not provided');
      return jsonResponse(
        {
          success: false,
          message: 'stripe-signature header was not provided for webhook',
          name: 'MISSING_SIGNATURE',
        },
        400,
      );
    }

    const resolvedEndpointSecret = endpointSecret ?? process.env.STRIPE_ENDPOINT_SECRET;
    if (!resolvedEndpointSecret) {
      logger.error('STRIPE_ENDPOINT_SECRET is required for webhook handling');
      return jsonResponse(
        {
          success: false,
          message: 'env STRIPE_ENDPOINT_SECRET is required for webhook handling',
          name: 'MISSING_ENDPOINT_SECRET',
        },
        500,
      );
    }

    const rawBody = await request.text();
    let event: StripeClient.Event;
    try {
      event = (stripeClient || stripe).webhooks.constructEvent(
        rawBody,
        signature,
        resolvedEndpointSecret,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const name = error instanceof Error ? error.name : 'SIGNATURE_VERIFICATION_FAILED';
      logger.warn('Stripe webhook signature verification failed', { error: message });
      return jsonResponse({ success: false, message, name }, 400);
    }

    try {
      return await processWebhookEvent(
        event,
        context,
        environment ?? process.env.STRIPE_WEBHOOK_ENVIRONMENT ?? '',
        stripeClient || stripe,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const name = error instanceof Error ? error.name : 'Error';
      logger.error('Stripe webhook processing failed', { error: message, type: event.type });
      const paymentChanged = error instanceof Error && error.cause === 'ORDER_PAYMENT_CHANGED';
      return jsonResponse({ success: false, message, name }, paymentChanged ? 400 : 500);
    }
  };

export const stripeWebhookHandler = createStripeWebhookHandler();
