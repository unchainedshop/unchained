import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import type StripeClient from 'stripe';
import {
  createOrderPaymentIntent,
  releasePaymentIntent,
  stripeAmount,
  upsertCustomer,
} from './stripe.ts';

const createClient = ({
  customers = {},
  paymentIntents = {},
}: {
  customers?: Record<string, unknown>;
  paymentIntents?: Record<string, unknown>;
} = {}) =>
  ({
    customers,
    paymentIntents,
  }) as unknown as StripeClient;

describe('Stripe gateway', () => {
  it('propagates customer search failures instead of creating duplicates', async () => {
    const searchError = new Error('Stripe search unavailable');
    const create = mock.fn();
    const stripeClient = createClient({
      customers: {
        search: mock.fn(async () => {
          throw searchError;
        }),
        create,
      },
    });

    await assert.rejects(
      upsertCustomer({ userId: 'user-1', name: 'Ada', email: 'ada@example.com' }, stripeClient),
      searchError,
    );
    assert.equal(create.mock.callCount(), 0);
  });

  it('keeps order payment invariants authoritative over transaction context', async () => {
    const create = mock.fn(async (params) => ({ id: 'pi_test', ...params }));
    const stripeClient = createClient({
      customers: {
        search: mock.fn(async () => ({
          data: [
            {
              id: 'cus_expected',
              name: 'Ada',
              email: 'ada@example.com',
              metadata: {},
            },
          ],
        })),
        update: mock.fn(),
        create: mock.fn(),
      },
      paymentIntents: { create },
    });

    await createOrderPaymentIntent(
      {
        userId: 'user-1',
        name: 'Ada',
        email: 'ada@example.com',
        order: {
          _id: 'order-12345678',
          currencyCode: 'CHF',
          contact: { emailAddress: 'buyer@example.com' },
        } as any,
        orderPayment: { _id: 'payment-1' } as any,
        total: { amount: 1234.4, currencyCode: 'CHF', decimals: 2 },
        descriptorPrefix: 'Unchained',
      },
      {
        amount: 1,
        currency: 'usd',
        customer: 'cus_untrusted',
        receipt_email: 'attacker@example.com',
        statement_descriptor_suffix: 'attacker',
        metadata: {
          orderId: 'other-order',
          orderPaymentId: 'other-payment',
          custom: 'preserved',
        },
        payment_method: 'pm_card_visa',
        transfer_data: { destination: 'acct_untrusted' },
        on_behalf_of: 'acct_untrusted',
        application_fee_amount: 1234,
        capture_method: 'manual',
      },
      stripeClient,
    );

    const [params] = create.mock.calls[0].arguments;
    assert.equal(params.transfer_data, undefined);
    assert.equal(params.on_behalf_of, undefined);
    assert.equal(params.application_fee_amount, undefined);
    assert.equal(params.amount, 1234);
    assert.equal(params.currency, 'chf');
    assert.equal(params.customer, 'cus_expected');
    assert.equal(params.receipt_email, 'buyer@example.com');
    assert.equal(params.payment_method, 'pm_card_visa');
    assert.equal(params.statement_descriptor_suffix, undefined);
    assert.equal(params.capture_method, undefined, 'only the provider configuration captures manually');
    assert.deepEqual(params.metadata, {
      custom: 'preserved',
      orderPaymentId: 'payment-1',
      orderId: 'order-12345678',
      userId: 'user-1',
      environment: '',
    });
  });

  it('authorizes only when the provider captures on confirmation', async () => {
    const create = mock.fn(async (params) => ({ id: 'pi_test', ...params }));
    await createOrderPaymentIntent(
      {
        userId: 'user-1',
        order: { _id: 'order-1', currencyCode: 'CHF' } as any,
        orderPayment: { _id: 'payment-1' } as any,
        total: { amount: 1000, currencyCode: 'CHF', decimals: 2 },
        customerId: 'cus_1',
        captureMethod: 'manual',
      },
      {},
      createClient({ paymentIntents: { create } }),
    );
    assert.equal(create.mock.calls[0].arguments[0].capture_method, 'manual');
  });

  it('releases a captured payment with a refund and an authorization by cancelling it', async () => {
    const cancel = mock.fn(async () => undefined);
    const refund = mock.fn(async () => undefined);
    const client = {
      paymentIntents: { cancel },
      refunds: { create: refund },
    } as unknown as StripeClient;
    await releasePaymentIntent(
      { id: 'pi_1', status: 'succeeded' } as StripeClient.PaymentIntent,
      client,
    );
    await releasePaymentIntent(
      { id: 'pi_2', status: 'requires_capture' } as StripeClient.PaymentIntent,
      client,
    );
    assert.deepEqual(refund.mock.calls[0].arguments, [
      { payment_intent: 'pi_1' },
      { idempotencyKey: 'refund-pi_1' },
    ]);
    assert.deepEqual(cancel.mock.calls[0].arguments, ['pi_2', {}, { idempotencyKey: 'cancel-pi_2' }]);
  });

  it('sends amounts in the minor unit Stripe uses for the currency', () => {
    assert.deepEqual(
      [
        { currencyCode: 'CHF', amount: 5900, decimals: 2 },
        { currencyCode: 'JPY', amount: 5900, decimals: 0 },
        { currencyCode: 'JPY', amount: 590000, decimals: 2 },
        { currencyCode: 'ISK', amount: 5900, decimals: 0 },
        { currencyCode: 'UGX', amount: 5900, decimals: 0 },
        { currencyCode: 'MGA', amount: 590000, decimals: 2 },
        { currencyCode: 'KWD', amount: 12340, decimals: 3 },
      ].map(stripeAmount),
      [5900, 5900, 5900, 590000, 590000, 5900, 12340],
    );
  });
});
