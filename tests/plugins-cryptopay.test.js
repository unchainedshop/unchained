import test from 'node:test';
import assert from 'node:assert';
import { createLoggedInGraphqlFetch, disconnect, setupDatabase, getServerBaseUrl } from './helpers.js';
import { USER_TOKEN } from './seeds/users.js';
import { SimplePaymentProvider } from './seeds/payments.js';
import { SimpleOrder, SimplePosition, SimplePayment } from './seeds/orders.js';
import { SimpleProduct } from './seeds/products.js';
import { BTC_DERIVATIONS, ETH_DERIVATIONS, BTCCurrency, ETHCurrency } from './seeds/cryptopay.js';

test.describe('Plugins: Cryptopay', () => {
  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);

    await db.collection('products').findOrInsertOne({
      ...SimpleProduct,
      _id: 'single-item-product-id',
    });

    await db.collection('currencies').findOrInsertOne(BTCCurrency);
    await db.collection('currencies').findOrInsertOne(ETHCurrency);

    const SimpleBtcProduct = {
      ...SimpleProduct,
      commerce: {
        pricing: [
          {
            amount: 10 ** 7, // 0.1 BTC
            minQuantity: 0,
            isTaxable: false,
            isNetPrice: false,
            currencyCode: 'BTC',
            countryCode: 'CH',
          },
        ],
      },
    };

    await db.collection('products').findOrInsertOne({
      ...SimpleBtcProduct,
      _id: 'single-btc-item-product-id',
    });

    await db.collection('payment-providers').findOrInsertOne({
      ...SimplePaymentProvider,
      _id: 'cryptopay-payment-provider',
      adapterKey: 'shop.unchained.payment.cryptopay',
      type: 'GENERIC',
    });

    // Add a demo order ready to checkout
    await db.collection('order_payments').findOrInsertOne({
      ...SimplePayment,
      _id: 'cryptopay-payment',
      paymentProviderId: 'cryptopay-payment-provider',
      orderId: 'cryptopay-order',
    });

    await db.collection('order_positions').findOrInsertOne({
      ...SimplePosition,
      _id: 'cryptopay-order-position',
      orderId: 'cryptopay-order',
      quantity: 1,
      productId: 'single-btc-item-product-id',
      calculation: [
        {
          category: 'ITEM',
          amount: 10 ** 7, // 0.1 BTC
          isTaxable: false,
          isNetPrice: false,
          meta: {
            adapter: 'shop.unchained.pricing.product-price',
          },
        },
      ],
    });

    await db.collection('orders').findOrInsertOne({
      ...SimpleOrder,
      _id: 'cryptopay-order',
      orderNumber: 'cryptopay',
      paymentId: 'cryptopay-payment',
      currencyCode: 'BTC',
      calculation: [
        {
          category: 'ITEMS',
          amount: 10 ** 7,
        },
        {
          category: 'PAYMENT',
          amount: 0,
        },
        {
          category: 'DELIVERY',
          amount: 0,
        },
        {
          category: 'DISCOUNTS',
          amount: 0,
        },
      ],
    });

    // Add a second demo order ready to checkout
    await db.collection('order_payments').findOrInsertOne({
      ...SimplePayment,
      _id: 'cryptopay-payment2',
      paymentProviderId: 'cryptopay-payment-provider',
      orderId: 'cryptopay-order2',
    });

    await db.collection('order_positions').findOrInsertOne({
      ...SimplePosition,
      _id: 'cryptopay-order-position2',
      orderId: 'cryptopay-order2',
      quantity: 1,
      productId: 'single-item-product-id',
    });

    await db.collection('orders').findOrInsertOne({
      ...SimpleOrder,
      _id: 'cryptopay-order2',
      orderNumber: 'cryptopay2',
      paymentId: 'cryptopay-payment2',
    });
  });

  test.after(async () => {
    await disconnect();
  });

  test('Derive address for first order', async () => {
    const { data } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation signPaymentProviderForCheckout($orderPaymentId: ID!) {
          signPaymentProviderForCheckout(orderPaymentId: $orderPaymentId)
        }
      `,
      variables: {
        orderPaymentId: 'cryptopay-payment',
      },
    });

    assert.deepStrictEqual(JSON.parse(data?.signPaymentProviderForCheckout), [
      { currencyCode: 'BTC', address: BTC_DERIVATIONS[0] },
      { currencyCode: 'ETH', address: ETH_DERIVATIONS[0] },
    ]);
  });

  test('Derive address for second order', async () => {
    const { data } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation signPaymentProviderForCheckout($orderPaymentId: ID!) {
          signPaymentProviderForCheckout(orderPaymentId: $orderPaymentId)
        }
      `,
      variables: {
        orderPaymentId: 'cryptopay-payment2',
      },
    });
    assert.deepStrictEqual(JSON.parse(data?.signPaymentProviderForCheckout), [
      { currencyCode: 'BTC', address: BTC_DERIVATIONS[1] },
      { currencyCode: 'ETH', address: ETH_DERIVATIONS[1] },
    ]);
  });

  test('Immutable derivations: Address for order payments should not change', async () => {
    const { data } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation signPaymentProviderForCheckout($orderPaymentId: ID!) {
          signPaymentProviderForCheckout(orderPaymentId: $orderPaymentId)
        }
      `,
      variables: {
        orderPaymentId: 'cryptopay-payment',
      },
    });
    assert.deepStrictEqual(JSON.parse(data?.signPaymentProviderForCheckout), [
      { currencyCode: 'BTC', address: BTC_DERIVATIONS[0] },
      { currencyCode: 'ETH', address: ETH_DERIVATIONS[0] },
    ]);
  });

  test('Payments Webhook (Cryptopay)', async () => {
    // Setup addresses for tests
    await db.collection('order_payments').updateOne(
      { _id: 'cryptopay-payment' },
      {
        $set: {
          context: [
            { currencyCode: 'BTC', address: BTC_DERIVATIONS[0] },
            { currencyCode: 'ETH', address: ETH_DERIVATIONS[0] },
          ],
        },
      },
    );
    await db.collection('order_payments').updateOne(
      { _id: 'cryptopay-payment2' },
      {
        $set: {
          context: [
            { currencyCode: 'BTC', address: BTC_DERIVATIONS[1] },
            { currencyCode: 'ETH', address: ETH_DERIVATIONS[1] },
          ],
        },
      },
    );

    await test('Invalid secret', async () => {
      const result = await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 8,
            address: BTC_DERIVATIONS[0],
            amount: 10 ** 8,
          },
          secret: 'invalid',
        }),
      });
      assert.partialDeepStrictEqual(await result.json(), { success: false });
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment' });
      assert.notStrictEqual(orderPayment.status, 'PAID');
    });

    await test('Pay too little for product with crypto prices', async () => {
      const result = await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 8,
            address: BTC_DERIVATIONS[0],
            amount: 5 ** 7,
          },
          secret: 'secret',
        }),
      });
      assert.deepStrictEqual(await result.json(), { success: true }); // the amount is too low but the webhook is still successful
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment' });
      assert.notStrictEqual(orderPayment.status, 'PAID');
    });

    await test('A wallet counted in other decimals than its currency pays nothing', async () => {
      await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 2,
            address: BTC_DERIVATIONS[0],
            amount: 10 ** 7,
          },
          secret: 'secret',
        }),
      });
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment' });
      assert.notStrictEqual(orderPayment.status, 'PAID');
    });

    await test('Pay product with crypto prices', async () => {
      const result = await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 8,
            address: BTC_DERIVATIONS[0],
            amount: 10 ** 7,
          },
          secret: 'secret',
        }),
      });
      assert.deepStrictEqual(await result.json(), { success: true });
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment' });
      assert.strictEqual(orderPayment.status, 'PAID');
    });

    await test('Pay too little for converted prices', async () => {
      await db.collection('product_rates').findOrInsertOne({
        baseCurrency: 'BTC',
        quoteCurrency: 'CHF',
        rate: 60000,
        timestamp: new Date(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 1), // 1 day
        archived: false,
      });
      const result = await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 8,
            address: BTC_DERIVATIONS[1],
            amount: 10 ** 5, // 60 Fr. at 60000 CHF / BTC, the order is 300 Fr.
          },
          secret: 'secret',
        }),
      });
      assert.deepStrictEqual(await result.json(), { success: true });
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment2' });
      assert.notStrictEqual(orderPayment.status, 'PAID');
    });

    await test('Pay product with fiat prices in BTC', async () => {
      const result = await fetch(`${getServerBaseUrl()}/payment/cryptopay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        duplex: 'half',
        body: JSON.stringify({
          wallet: {
            currencyCode: 'BTC',
            contract: null,
            decimals: 8,
            address: BTC_DERIVATIONS[1],
            amount: 6 * 10 ** 5, // 360 Fr. at 60000 CHF / BTC
          },
          secret: 'secret',
        }),
      });
      assert.deepStrictEqual(await result.json(), { success: true });
      const orderPayment = await db.collection('order_payments').findOne({ _id: 'cryptopay-payment2' });
      assert.strictEqual(orderPayment.status, 'PAID');
    });
  });
});
