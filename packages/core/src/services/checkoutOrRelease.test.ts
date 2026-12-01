import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { OrderPayment } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { PaymentDirector } from '../directors/index.ts';
import { checkoutOrReleaseService } from './checkoutOrRelease.ts';

const checkoutOrRelease = (
  t: TestContext,
  {
    status = null as string | null,
    paymentId = 'payment',
    payment = { status: null, transactionId: undefined } as Record<string, unknown>,
    paysOrder = true,
    charges = true,
    lockedLock = '',
    paidBeforeTheDecision = false,
    transactionId = 'tx',
  },
) => {
  const order = { _id: 'order', status, paymentId };
  const cancel = t.mock.fn(async () => true);
  const actions = t.mock.method(PaymentDirector, 'actions', async () => ({ cancel }));
  const charge = t.mock.method(PaymentDirector, 'chargeOrderPayment', async () => {
    if (charges && !payment.status) Object.assign(payment, { status: 'PAID', transactionId: 'tx' });
  });
  const checkoutLocks: string[] = [];
  const modules = {
    orders: {
      acquireLock: async (orderId: string, identifier: string) => {
        if (identifier === lockedLock)
          throw new Error(`Could not acquire lock ${identifier}:${orderId}`);
        if (identifier === 'checkout') checkoutLocks.push(identifier);
        if (paidBeforeTheDecision && checkoutLocks.length === 2) {
          Object.assign(order, { status: 'CONFIRMED' });
          Object.assign(payment, { status: 'PAID', transactionId: 'tx' });
        }
        return { [Symbol.asyncDispose]: async () => undefined };
      },
      findOrder: async () => order,
      isCart: (cart: { status: string | null }) => cart.status === null,
      updateStatus: async (_orderId: string, update: { status: string }) =>
        Object.assign(order, { status: update.status }),
      payments: { findOrderPayment: async () => payment },
      deliveries: { findDelivery: async () => null },
    },
    payment: { paymentProviders: { findProvider: async () => ({ _id: 'provider' }) } },
  } as unknown as Modules;
  const orderPayment = { _id: 'payment', orderId: 'order', paymentProviderId: 'provider' };
  const result = checkoutOrReleaseService.call(modules, orderPayment as OrderPayment, {
    transactionId,
    paymentContext: {},
    paysOrder: async () => paysOrder,
  });
  return { result, cancel, actions, charge };
};

describe('checkoutOrReleaseService', () => {
  it('releases the reported transaction through the adapter when the cart switched its payment', async (t) => {
    const { result, cancel, actions } = checkoutOrRelease(t, { paymentId: 'other' });
    assert.deepEqual(await result, { releasedBecause: 'The selected order payment has changed' });
    assert.deepEqual(actions.mock.calls[0].arguments[1], {
      orderPayment: {
        _id: 'payment',
        orderId: 'order',
        paymentProviderId: 'provider',
        transactionId: 'tx',
      },
    });
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('keeps a transaction that can still pay its cart when the checkout fails', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {});
    await assert.rejects(result, { name: 'ContactMissingError' });
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('releases a transaction that can no longer pay its cart when the checkout fails', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, { paysOrder: false });
    assert.deepEqual(await result, { releasedBecause: 'Contact data not provided' });
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('never releases a transaction its payment is recorded as paid with', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {
      paymentId: 'other',
      payment: { status: 'PAID', transactionId: 'tx' },
    });
    await assert.rejects(result, { name: 'OrderPaymentChangedError' });
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('releases a transaction when another transaction paid the order', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {
      status: 'CONFIRMED',
      payment: { status: 'PAID', transactionId: 'another' },
    });
    assert.deepEqual(await result, { releasedBecause: 'it did not pay order order' });
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('releases a transaction the payment adapter did not charge', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, { status: 'PENDING', charges: false });
    assert.deepEqual(await result, { releasedBecause: 'it did not pay order order' });
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('keeps a transaction its order is paid with', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {
      status: 'CONFIRMED',
      payment: { status: 'PAID', transactionId: 'tx' },
    });
    assert.equal((await result).order?.status, 'CONFIRMED');
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('keeps a transaction its order is paid with when the provider id was stored as a number', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {
      status: 'CONFIRMED',
      payment: { status: 'PAID', transactionId: 15484649 },
      transactionId: '15484649',
    });
    assert.equal((await result).order?.status, 'CONFIRMED');
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('keeps a late transaction for an order confirmed without payment', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, { status: 'FULFILLED' });
    assert.equal((await result).order?.status, 'FULFILLED');
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('charges an order that waits for its payment', async (t) => {
    const { result, charge, cancel } = checkoutOrRelease(t, { status: 'PENDING' });
    assert.equal((await result).order?.status, 'PENDING');
    assert.equal(charge.mock.callCount(), 1);
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('keeps the transaction an order waits for when processing it fails', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, {
      status: 'PENDING',
      lockedLock: 'confirm-reject',
    });
    await assert.rejects(result, /Could not acquire lock confirm-reject:order/);
    assert.equal(cancel.mock.callCount(), 0);
  });

  it('decides under the checkout lock, after a checkout that paid the order with the transaction', async (t) => {
    const { result, cancel } = checkoutOrRelease(t, { paysOrder: false, paidBeforeTheDecision: true });
    await assert.rejects(result, { name: 'ContactMissingError' });
    assert.equal(cancel.mock.callCount(), 0);
  });
});
