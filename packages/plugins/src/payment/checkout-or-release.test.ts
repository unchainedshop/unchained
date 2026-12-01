import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkoutOrRelease } from './checkout-or-release.ts';

const checkout = ({
  status = null,
  paymentId = 'payment',
  payment = { status: null, transactionId: undefined } as Record<string, unknown>,
  failure = undefined as Error | undefined,
  paysTotal = true,
}) => {
  const order = { _id: 'order', status, paymentId, currencyCode: 'CHF', calculation: [] };
  const calls = { release: 0, processOrder: 0 };
  const context = {
    modules: {
      orders: {
        findOrder: async () => order,
        isCart: ({ status: orderStatus }) => orderStatus === null,
        payments: { findOrderPayment: async () => payment },
      },
      currencies: { findCurrency: async () => ({ decimals: 2 }) },
    },
    services: {
      orders: {
        checkoutOrder: async () => {
          if (failure) throw failure;
          return order;
        },
        processOrder: async () => {
          calls.processOrder += 1;
          return order;
        },
      },
    },
  } as any;
  const result = checkoutOrRelease(
    {
      orderPayment: { _id: 'payment', orderId: 'order' } as any,
      transactionId: 'tx',
      paymentContext: {},
      paysTotal: () => paysTotal,
      release: async () => {
        calls.release += 1;
      },
    },
    context,
  );
  return { result, calls };
};

const soldOut = Object.assign(new Error('Not enough units left'), { name: 'ProductSoldOutError' });

describe('checkoutOrRelease', () => {
  it('releases a payment for a cart that sold out or can no longer be paid with it', async () => {
    for (const cart of [
      { failure: soldOut },
      { failure: new Error('The price has changed'), paysTotal: false },
      { failure: new Error('The selected order payment has changed'), paymentId: 'other' },
    ]) {
      const { result, calls } = checkout(cart);
      assert.deepEqual(await result, { releasedBecause: cart.failure.message });
      assert.equal(calls.release, 1);
    }
  });

  it('keeps a payment that can still pay its cart when the checkout fails', async () => {
    const { result, calls } = checkout({ failure: new Error('Contact data not provided') });
    await assert.rejects(result, /Contact data not provided/);
    assert.equal(calls.release, 0);
  });

  it('keeps the payment of a confirmed order when a later step fails', async () => {
    const { result, calls } = checkout({
      status: 'CONFIRMED',
      payment: { status: 'PAID', transactionId: 'tx' },
      failure: new Error('Delivery failed'),
    });
    await assert.rejects(result, /Delivery failed/);
    assert.equal(calls.release, 0);
  });

  it('never releases a transaction its payment is recorded as paid with', async () => {
    const { result, calls } = checkout({
      paymentId: 'other',
      payment: { status: 'PAID', transactionId: 'tx' },
      failure: new Error('The selected order payment has changed'),
    });
    await assert.rejects(result, /The selected order payment has changed/);
    assert.equal(calls.release, 0);
  });

  it('releases a payment that did not pay its order', async () => {
    for (const order of [
      { status: 'CONFIRMED', payment: { status: 'PAID', transactionId: 'another' } },
      { status: 'PENDING' },
      { status: 'CONFIRMED', paymentId: 'other' },
    ]) {
      const { result, calls } = checkout(order);
      assert.deepEqual(await result, { releasedBecause: 'it did not pay order order' });
      assert.equal(calls.release, 1);
    }
  });

  it('keeps a payment of an order paid with it or confirmed without payment', async () => {
    for (const order of [
      { status: 'CONFIRMED', payment: { status: 'PAID', transactionId: 'tx' } },
      { status: 'FULFILLED' },
    ]) {
      const { result, calls } = checkout(order);
      assert.equal((await result).order?.status, order.status);
      assert.equal(calls.release, 0);
    }
  });

  it('processes an order that waits for its payment', async () => {
    const { result, calls } = checkout({ status: 'PENDING' });
    await result;
    assert.equal(calls.processOrder, 1);
  });
});
