import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import type StripeClient from 'stripe';
import type { UnchainedCore } from '@unchainedshop/core';
import { createStripeWebhookHandler } from './api.ts';

const event = {
  id: 'evt_1',
  type: 'payment_intent.succeeded',
  data: {
    object: {
      id: 'pi_1',
      amount: 1000,
      currency: 'chf',
      metadata: { environment: 'test', orderPaymentId: 'payment-1' },
    },
  },
};

const deliverPaymentIntentEvent = async (
  checkout: () => Promise<unknown>,
  { type = event.type, previousStatus = null as string | null, intent = {} } = {},
) => {
  const delivered = { ...event, type, data: { object: { ...event.data.object, ...intent } } };
  const constructEvent = mock.fn(() => delivered);
  const logEvent = mock.fn();
  const findOrderPayment = mock.fn(async () => ({ _id: 'payment-1', orderId: 'order-1' }));
  const findOrder = mock.fn(async () => ({ _id: 'order-1', status: previousStatus }));
  const checkoutOrRelease = mock.fn(checkout);
  const handler = createStripeWebhookHandler({
    stripeClient: { webhooks: { constructEvent } } as unknown as StripeClient,
    endpointSecret: 'whsec_test',
    environment: 'test',
  });
  const context = {
    modules: {
      orders: { findOrder, payments: { logEvent, findOrderPayment } },
      currencies: { findCurrency: async () => ({ isoCode: 'CHF', decimals: 2 }) },
    },
    services: { orders: { checkoutOrRelease } },
  } as unknown as UnchainedCore;
  const rawBody = JSON.stringify(event);

  const response = await handler(
    new Request('https://example.com/payment/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 'signature' },
      body: rawBody,
    }),
    context,
  );
  return { response, rawBody, constructEvent, logEvent, findOrderPayment, checkoutOrRelease };
};

const confirmed = async () => ({ order: { _id: 'order-1', status: 'CONFIRMED' } });

describe('Stripe webhook handler', () => {
  it('verifies the raw body and checks out the payment intent through core services', async () => {
    const { response, rawBody, constructEvent, logEvent, findOrderPayment, checkoutOrRelease } =
      await deliverPaymentIntentEvent(confirmed);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: 'order CONFIRMED',
      orderId: 'order-1',
    });
    assert.deepEqual(constructEvent.mock.calls[0].arguments, [rawBody, 'signature', 'whsec_test']);
    assert.deepEqual(findOrderPayment.mock.calls[0].arguments, [{ orderPaymentId: 'payment-1' }]);
    assert.deepEqual(logEvent.mock.calls[0].arguments, [
      'payment-1',
      { id: event.id, type: event.type },
    ]);
    const [orderPayment, { transactionId, paymentContext }] = checkoutOrRelease.mock.calls[0]
      .arguments as any;
    assert.deepEqual(
      [orderPayment._id, transactionId, paymentContext],
      ['payment-1', 'pi_1', { paymentIntentId: 'pi_1' }],
    );
  });

  it('tells apart an event that changed nothing, e.g. the one after capturing', async () => {
    const { response } = await deliverPaymentIntentEvent(confirmed, { previousStatus: 'CONFIRMED' });
    assert.deepEqual(await response.json(), {
      success: true,
      message: 'order already CONFIRMED',
      orderId: 'order-1',
    });
  });

  it('checks out an authorized payment intent that is captured on confirmation', async () => {
    const { response, checkoutOrRelease } = await deliverPaymentIntentEvent(confirmed, {
      type: 'payment_intent.amount_capturable_updated',
    });
    assert.equal(response.status, 200);
    assert.equal(checkoutOrRelease.mock.callCount(), 1);
  });

  it('answers a payment that core released', async () => {
    const { response } = await deliverPaymentIntentEvent(async () => ({
      releasedBecause: 'Not enough units left',
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'payment released: Not enough units left',
    });
  });

  it('answers 500 when core keeps the payment of a failed checkout', async () => {
    const { response } = await deliverPaymentIntentEvent(async () => {
      throw Object.assign(new Error('Billing address not provided'), {
        name: 'BillingAddressMissingError',
      });
    });
    assert.equal(response.status, 500);
  });

  it('pays an order of the amount and currency of the payment intent', async () => {
    const { checkoutOrRelease } = await deliverPaymentIntentEvent(confirmed);
    const [, { paysOrder }] = checkoutOrRelease.mock.calls[0].arguments as any;
    const orderOf = (amount: number, currencyCode = 'CHF') => ({
      currencyCode,
      calculation: [{ category: 'ITEMS', amount }],
    });
    assert.deepEqual(
      await Promise.all([orderOf(1000), orderOf(2000), orderOf(1000, 'EUR')].map(paysOrder)),
      [true, false, false],
    );
  });

  it('does not pay an order with a partial authorization, whose amount Stripe lowers', async () => {
    const { checkoutOrRelease } = await deliverPaymentIntentEvent(confirmed, {
      type: 'payment_intent.amount_capturable_updated',
      intent: { status: 'requires_capture', amount: 700, amount_capturable: 700 },
    });
    const [, { paysOrder }] = checkoutOrRelease.mock.calls[0].arguments as any;
    assert.equal(
      await paysOrder({ currencyCode: 'CHF', calculation: [{ category: 'ITEMS', amount: 1000 }] }),
      false,
    );
  });
});
