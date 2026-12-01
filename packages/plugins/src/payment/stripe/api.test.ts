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

const deliverPaymentIntentSucceeded = async (
  orderAfterCheckout: { _id: string; paymentId: string; status: string },
  {
    type = event.type,
    status = 'succeeded',
    checkout = async () => orderAfterCheckout,
    previousStatus = null,
    processedStatus = 'CONFIRMED',
    paidWith = 'pi_1',
    cartPaymentId = 'payment-1',
    cartTotal = 1000,
  }: {
    type?: string;
    status?: string;
    checkout?: () => Promise<unknown>;
    previousStatus?: string | null;
    processedStatus?: string;
    paidWith?: string | null;
    cartPaymentId?: string;
    cartTotal?: number;
  } = {},
) => {
  const delivered = { ...event, type, data: { object: { ...event.data.object, status } } };
  const constructEvent = mock.fn(() => delivered);
  const logEvent = mock.fn();
  const findOrderPayment = mock.fn(async () => ({
    _id: 'payment-1',
    orderId: 'order-1',
    status: paidWith ? 'PAID' : 'OPEN',
    transactionId: paidWith,
  }));
  const findOrder = mock.fn(async () => ({
    _id: 'order-1',
    status: previousStatus,
    paymentId: cartPaymentId,
    currencyCode: 'CHF',
    calculation: [{ category: 'ITEMS', amount: cartTotal }],
  }));
  const checkoutOrder = mock.fn(checkout);
  const processOrder = mock.fn(async () => ({ ...orderAfterCheckout, status: processedStatus }));
  const cancel = mock.fn(async () => undefined);
  const refund = mock.fn(async () => undefined);
  const handler = createStripeWebhookHandler({
    stripeClient: {
      webhooks: { constructEvent },
      paymentIntents: { cancel },
      refunds: { create: refund },
    } as unknown as StripeClient,
    endpointSecret: 'whsec_test',
    environment: 'test',
  });
  const context = {
    modules: {
      orders: {
        findOrder,
        isCart: (order: { status: string | null }) => order.status === null,
        payments: { logEvent, findOrderPayment },
      },
      currencies: { findCurrency: async () => ({ isoCode: 'CHF', decimals: 2 }) },
    },
    services: { orders: { checkoutOrder, processOrder } },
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
  return {
    response,
    rawBody,
    constructEvent,
    logEvent,
    findOrderPayment,
    checkoutOrder,
    processOrder,
    cancel,
    refund,
  };
};

describe('Stripe webhook handler', () => {
  it('verifies the raw body and processes a payment intent through core services', async () => {
    const {
      response,
      rawBody,
      constructEvent,
      logEvent,
      findOrderPayment,
      checkoutOrder,
      processOrder,
    } = await deliverPaymentIntentSucceeded({
      _id: 'order-1',
      paymentId: 'payment-1',
      status: 'CONFIRMED',
    });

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
    assert.deepEqual(checkoutOrder.mock.calls[0].arguments, [
      'order-1',
      { expectedPaymentId: 'payment-1', paymentContext: { paymentIntentId: 'pi_1' } },
    ]);
    assert.equal(processOrder.mock.callCount(), 0);
  });

  it('tells apart an event that changed nothing, e.g. the one after capturing', async () => {
    const confirmedOrder = { _id: 'order-1', paymentId: 'payment-1', status: 'CONFIRMED' };
    const { response } = await deliverPaymentIntentSucceeded(confirmedOrder, {
      previousStatus: 'CONFIRMED',
    });
    assert.deepEqual(await response.json(), {
      success: true,
      message: 'order already CONFIRMED',
      orderId: 'order-1',
    });
  });

  it('processes an order that waits for its payment', async () => {
    const pendingOrder = { _id: 'order-1', paymentId: 'payment-1', status: 'PENDING' };
    const { response, processOrder } = await deliverPaymentIntentSucceeded(pendingOrder);

    assert.equal(response.status, 200);
    assert.deepEqual(processOrder.mock.calls[0].arguments, [
      pendingOrder,
      { paymentContext: { paymentIntentId: 'pi_1' } },
    ]);
  });
});

describe('Stripe webhook handler with reservations', () => {
  const soldOut = async () => {
    throw Object.assign(new Error('Not enough units left'), { name: 'ProductSoldOutError' });
  };

  it('checks out an authorized payment intent that is captured on confirmation', async () => {
    const { response, checkoutOrder } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'CONFIRMED' },
      { type: 'payment_intent.amount_capturable_updated', status: 'requires_capture' },
    );
    assert.equal(response.status, 200);
    assert.equal(checkoutOrder.mock.callCount(), 1);
  });

  it('cancels the authorization when the reserved units sold out meanwhile', async () => {
    const { response, cancel, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'OPEN' },
      {
        type: 'payment_intent.amount_capturable_updated',
        status: 'requires_capture',
        checkout: soldOut,
        paidWith: null,
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'payment released: Not enough units left',
    });
    assert.deepEqual(cancel.mock.calls[0].arguments, ['pi_1']);
    assert.equal(refund.mock.callCount(), 0);
  });

  it('refunds a captured payment when the reserved units sold out meanwhile', async () => {
    const { response, cancel, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'OPEN' },
      { checkout: soldOut, paidWith: null },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(refund.mock.calls[0].arguments, [{ payment_intent: 'pi_1' }]);
    assert.equal(cancel.mock.callCount(), 0);
  });
});

describe('Stripe webhook handler with payments that can no longer pay their order', () => {
  const failingWith = (name: string, message: string) => async () => {
    throw Object.assign(new Error(message), { name });
  };

  it('refunds the payment when the cart switched to another payment', async () => {
    const { response, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'OPEN' },
      {
        checkout: failingWith('OrderPaymentChangedError', 'The selected order payment has changed'),
        cartPaymentId: 'payment-2',
        paidWith: null,
      },
    );
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'payment released: The selected order payment has changed',
    });
    assert.deepEqual(refund.mock.calls[0].arguments, [{ payment_intent: 'pi_1' }]);
  });

  it('refunds the payment when the cart total changed', async () => {
    const { response, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'OPEN' },
      {
        checkout: failingWith('Error', 'The price has changed since the intent has been created'),
        cartTotal: 2000,
        paidWith: null,
      },
    );
    assert.equal((await response.json()).success, false);
    assert.deepEqual(refund.mock.calls[0].arguments, [{ payment_intent: 'pi_1' }]);
  });

  it('keeps the payment when the checkout fails for a reason the shopper can fix', async () => {
    const { response, cancel, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'OPEN' },
      { checkout: failingWith('BillingAddressMissingError', 'Billing address not provided') },
    );
    assert.equal(response.status, 500);
    assert.equal(cancel.mock.callCount() + refund.mock.callCount(), 0);
  });

  it('refunds a second payment for an order another payment paid', async () => {
    const { response, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'CONFIRMED' },
      { previousStatus: 'CONFIRMED', paidWith: 'pi_other' },
    );
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'payment released: it did not pay order order-1',
    });
    assert.deepEqual(refund.mock.calls[0].arguments, [{ payment_intent: 'pi_1' }]);
  });

  it('cancels an authorization the payment provider does not accept', async () => {
    const { response, cancel } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'PENDING' },
      {
        type: 'payment_intent.amount_capturable_updated',
        status: 'requires_capture',
        processedStatus: 'PENDING',
        paidWith: null,
      },
    );
    assert.equal((await response.json()).success, false);
    assert.deepEqual(cancel.mock.calls[0].arguments, ['pi_1']);
  });

  it('keeps a late payment for an order confirmed without it', async () => {
    const { response, cancel, refund } = await deliverPaymentIntentSucceeded(
      { _id: 'order-1', paymentId: 'payment-1', status: 'CONFIRMED' },
      { previousStatus: 'CONFIRMED', paidWith: null },
    );
    assert.equal((await response.json()).message, 'order already CONFIRMED');
    assert.equal(cancel.mock.callCount() + refund.mock.callCount(), 0);
  });
});
