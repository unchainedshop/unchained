import test from 'node:test';
import assert from 'node:assert';
import { createLoggedInGraphqlFetch, disconnect, setupDatabase, getServerBaseUrl } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import { SimplePaymentProvider } from './seeds/payments.js';
import { SimpleOrder, SimplePosition, SimplePayment } from './seeds/orders.js';
import webhookReserved from './seeds/payrexx_webhook_reserved.js';

const payrexxInstance = 'unchained-test';

test.describe('Plugins: Payrexx', () => {
  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);

    // Add a payrexx provider
    await db.collection('payment-providers').findOrInsertOne({
      ...SimplePaymentProvider,
      _id: 'd4d4d4d4d4',
      adapterKey: 'shop.unchained.payment.payrexx',
      type: 'GENERIC',
      configuration: [{ key: 'instance', value: payrexxInstance }],
    });

    // Add a demo order ready to checkout
    await db.collection('order_payments').findOrInsertOne({
      ...SimplePayment,
      _id: '1111112222',
      paymentProviderId: 'd4d4d4d4d4',
      orderId: 'payrexx-order',
    });

    await db.collection('order_positions').findOrInsertOne({
      ...SimplePosition,
      _id: 'payrexx-order-position',
      orderId: 'payrexx-order',
    });

    await db.collection('orders').findOrInsertOne({
      ...SimpleOrder,
      _id: 'payrexx-order',
      orderNumber: 'payrexx',
      paymentId: '1111112222',
    });

    // Add a second demo order ready to checkout
    await db.collection('order_payments').findOrInsertOne({
      ...SimplePayment,
      _id: 'payrexx-payment2',
      paymentProviderId: 'd4d4d4d4d4',
      orderId: 'payrexx-order2',
    });

    await db.collection('order_positions').findOrInsertOne({
      ...SimplePosition,
      _id: 'payrexx-order-position2',
      orderId: 'payrexx-order2',
    });

    await db.collection('orders').findOrInsertOne({
      ...SimpleOrder,
      _id: 'payrexx-order2',
      orderNumber: 'payrexx2',
      paymentId: 'payrexx-payment2',
    });
  });

  test.after(async () => {
    await disconnect();
  });

  test(
    'mutation.signPaymentProviderForCheckout starts transaction and validates',
    { timeout: 10000 },
    async () => {
      const {
        data: { signPaymentProviderForCheckout },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation signPaymentProviderForCheckout($transactionContext: JSON, $orderPaymentId: ID!) {
            signPaymentProviderForCheckout(
              transactionContext: $transactionContext
              orderPaymentId: $orderPaymentId
            )
          }
        `,
        variables: {
          orderPaymentId: '1111112222',
          transactionContext: {},
        },
      });

      const { status, data } = JSON.parse(signPaymentProviderForCheckout);
      assert.strictEqual(status, 'success');

      const [{ link, hash }] = data;
      const url = `https://${payrexxInstance}.payrexx.com/?payment=${hash}`;
      assert.strictEqual(link, url);

      const result = await fetch(url);
      assert.strictEqual(result.status, 200);
    },
  );

  test('webhook: ignore transaction with status waiting', async () => {
    const webhookBody = {
      transaction: { status: 'waiting' },
    };
    const result = await fetch(`${getServerBaseUrl()}/payment/payrexx`, {
      method: 'POST',
      duplex: 'half',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webhookBody),
    });
    assert.strictEqual(result.status, 200);
    const text = await result.text();
    assert.ok(text.includes('ignored'));
  });

  test('webhook: checkout order when transaction has status reserved', async () => {
    const webhookBody = {
      ...webhookReserved,
      transaction: {
        ...webhookReserved.transaction,
        referenceId: '1111112222',
        invoice: {
          ...webhookReserved.transaction.invoice,
          paymentRequestId: 1000001,
        },
      },
    };
    const result = await fetch(`${getServerBaseUrl()}/payment/payrexx`, {
      method: 'POST',
      duplex: 'half',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webhookBody),
    });
    assert.strictEqual(result.status, 200);
  });

  const postWebhook = async (transaction) =>
    fetch(`${getServerBaseUrl()}/payment/payrexx`, {
      method: 'POST',
      duplex: 'half',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...webhookReserved,
        transaction: { ...webhookReserved.transaction, ...transaction },
      }),
    });

  test('webhook: does not check out an order payment of a different payment provider', async () => {
    const result = await postWebhook({
      referenceId: 'simple-order-payment',
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });

    assert.strictEqual(result.status, 400);
    const order = await db.collection('orders').findOne({ _id: 'simple-order' });
    assert.strictEqual(order.status, null);
  });

  test('webhook: releases a payment for a cart that switched away from payrexx, but no other reservation', async () => {
    await db.collection('order_payments').insertOne({
      ...SimplePayment,
      _id: 'payrexx-stale-payment',
      paymentProviderId: 'd4d4d4d4d4',
      orderId: 'simple-order',
    });
    const result = await postWebhook({
      referenceId: 'payrexx-stale-payment',
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });

    assert.strictEqual(result.status, 200);
    assert.deepStrictEqual(await result.json(), {
      message: 'payment released: The selected order payment has changed',
    });
    const order = await db.collection('orders').findOne({ _id: 'simple-order' });
    assert.strictEqual(order.status, null);
  });

  test('webhook: stores the gateway id Payrexx reports, and a second delivery changes nothing', async () => {
    const payment = await db.collection('order_payments').findOne({ _id: '1111112222' });
    assert.deepStrictEqual([payment.status, payment.transactionId], ['PAID', '1000001']);

    const result = await postWebhook({
      referenceId: '1111112222',
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual((await result.json()).message, 'checkout successful');
    const order = await db.collection('orders').findOne({ _id: 'payrexx-order' });
    assert.strictEqual(order.status, 'CONFIRMED');
  });

  test('webhook: ignores a transaction that cannot pay an order', async () => {
    const result = await postWebhook({
      status: 'declined',
      referenceId: 'payrexx-payment2',
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual((await result.json()).ignored, true);
  });

  test('an order whose gateway was cancelled cannot be confirmed', async () => {
    await db.collection('order_payments').insertOne({
      ...SimplePayment,
      _id: 'da7a000003',
      paymentProviderId: 'd4d4d4d4d4',
      orderId: 'payrexx-cancelled',
      status: 'PAID',
      transactionId: '1000002',
    });
    await db.collection('orders').insertOne({
      ...SimpleOrder,
      _id: 'payrexx-cancelled',
      orderNumber: 'payrexx-cancelled',
      paymentId: 'da7a000003',
      status: 'PENDING',
    });

    const { errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
      query: 'mutation { confirmOrder(orderId: "payrexx-cancelled") { _id } }',
    });
    assert.strictEqual(errors?.[0]?.extensions?.code, 'OrderPaymentNotCapturableError');
    const { status } = await db.collection('orders').findOne({ _id: 'payrexx-cancelled' });
    assert.strictEqual(status, 'PENDING');
  });

  test('webhook: rejects a referenceId that is not a string', async () => {
    const result = await postWebhook({
      referenceId: { $gt: '' },
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });

    assert.strictEqual(result.status, 400);
    const checkedOut = await db.collection('orders').countDocuments({
      _id: { $in: ['simple-order', 'discounted-order'] },
      status: { $ne: null },
    });
    assert.strictEqual(checkedOut, 0);
  });

  test('webhook: does not write a log entry for an unverified referenceId', async () => {
    await postWebhook({
      referenceId: 'simple-order-payment',
      id: 'unverified-transaction',
      invoice: { ...webhookReserved.transaction.invoice, paymentRequestId: 1000001 },
    });

    const logged = await db
      .collection('order_payments')
      .countDocuments({ 'log.transactionId': 'unverified-transaction' });
    assert.strictEqual(logged, 0);
  });
});
