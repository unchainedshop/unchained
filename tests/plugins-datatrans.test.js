import { createLoggedInGraphqlFetch, disconnect, setupDatabase, getServerBaseUrl } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN, User } from './seeds/users.js';
import { SimplePaymentProvider } from './seeds/payments.js';
import { SimpleOrder, SimplePosition, SimplePayment, SimpleDelivery } from './seeds/orders.js';
import { SimpleProduct } from './seeds/products.js';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert';

test.describe('Plugins: Datatrans', () => {
  const merchantId = '1100004624';
  const amount = '20000';
  const currency = 'CHF';

  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);

    // Add a datatrans provider
    await db.collection('payment-providers').findOrInsertOne({
      ...SimplePaymentProvider,
      _id: 'd4d4d4d4d4',
      adapterKey: 'shop.unchained.datatrans',
      type: 'GENERIC',
      configuration: [{ key: 'merchantId', value: merchantId }],
    });

    // Add a demo order ready to checkout
    await db.collection('order_payments').findOrInsertOne({
      ...SimplePayment,
      _id: '1111112222',
      paymentProviderId: 'd4d4d4d4d4',
      orderId: 'datatrans-order',
    });

    await db.collection('order_positions').findOrInsertOne({
      ...SimplePosition,
      _id: 'datatrans-order-position',
      orderId: 'datatrans-order',
    });

    await db.collection('orders').findOrInsertOne({
      ...SimpleOrder,
      _id: 'datatrans-order',
      orderNumber: 'datatrans',
      paymentId: '1111112222',
    });

    // Give each alias checkout its own cart, payment, and delivery without seeded discounts.
    for (const orderId of [
      'datatrans-stored-alias',
      'datatrans-preferred-alias',
      'datatrans-foreign-transaction',
    ]) {
      await db.collection('order_payments').findOrInsertOne({
        ...SimplePayment,
        _id: `${orderId}-payment`,
        paymentProviderId: 'd4d4d4d4d4',
        orderId,
      });

      await db.collection('order_deliveries').findOrInsertOne({
        ...SimpleDelivery,
        _id: `${orderId}-delivery`,
        orderId,
      });

      await db.collection('orders').findOrInsertOne({
        ...SimpleOrder,
        _id: orderId,
        orderNumber: orderId,
        paymentId: `${orderId}-payment`,
        deliveryId: `${orderId}-delivery`,
        calculation: [],
      });
    }
  });

  test.after(async () => {
    await disconnect();
  });

  // The mocked API answers with a transaction that the sandbox does not know
  const assertSandboxStartPage = async (url) => {
    if (process.env.MOCK_APIS) return;
    const result = await fetch(url);
    assert.ok(result.ok, `${url} answered ${result.status}`);
    const text = await result.text();
    assert.equal(text.match(/incorrect request/), null);
    assert.equal(text.match(/error/), null);
  };

  test.describe('Mutation.signPaymentProviderForCredentialRegistration (Datatrans)', () => {
    test('starts a new transaction and checks if it is valid', async () => {
      const { data: { signPaymentProviderForCredentialRegistration } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation signPaymentProviderForCredentialRegistration($paymentProviderId: ID!) {
            signPaymentProviderForCredentialRegistration(paymentProviderId: $paymentProviderId)
          }
        `,
        variables: {
          paymentProviderId: 'd4d4d4d4d4',
        },
      });

      const { location, transactionId } = JSON.parse(signPaymentProviderForCredentialRegistration);

      const url = `https://pay.sandbox.datatrans.com/v1/start/${transactionId}`;
      assert.strictEqual(location, url);
      await assertSandboxStartPage(url);
    });
  });

  test.describe('mutation.signPaymentProviderForCheckout (Datatrans) should', () => {
    test('starts a new transaction and checks if it is valid', { timeout: 10000 }, async () => {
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

      const { location, transactionId } = JSON.parse(signPaymentProviderForCheckout);

      const url = `https://pay.sandbox.datatrans.com/v1/start/${transactionId}`;
      assert.strictEqual(location, url);
      await assertSandboxStartPage(url);
    });
  });

  test.describe('Datatrans Hooks', () => {
    test('mocks ingress accepted card_check webhook call', async () => {
      const paymentProviderId = 'd4d4d4d4d4';
      const transactionId = 'card_check_authorized';
      const userId = User._id;
      const sign = '5118c93025fdb16a110cdde3aa7669422da320cfe9478e35b531f45c4619d4db';
      const refno = Buffer.from(paymentProviderId, 'hex').toString('base64');
      const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        duplex: 'half',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=12424123412,s0=${sign}`,
        },
        body: `{"card":{"3D":{"authenticationResponse":"D"},"alias":"70119122433810042","expiryMonth":"12","expiryYear":"21","info":{"brand":"VISA CREDIT","country":"GB","issuer":"DATATRANS","type":"credit","usage":"consumer"},"masked":"424242xxxxxx4242"},"currency":"${currency}","detail":{"authorize":{"acquirerAuthorizationCode":"100055"}},"history":[{"action":"init","date":"2021-09-03T08:00:32Z","ip":"212.232.234.26","source":"api","success":true},{"action":"authorize","date":"2021-09-03T08:00:55Z","ip":"212.232.234.26","source":"redirect","success":true}],"language":"de","paymentMethod":"VIS","refno":"${refno}","refno2":"${userId}","status":"authorized","transactionId":"${transactionId}","type":"card_check"}`,
      });
      assert.strictEqual(result.status, 200);

      const paymentCredential = await db
        .collection('payment_credentials')
        .findOne({ paymentProviderId });

      assert.notStrictEqual(paymentCredential, null);
    });
    test('mocks ingress accepted card_check webhook call with wrong signature', async () => {
      const paymentProviderId = 'd4d4d4d4d4';
      const transactionId = 'card_check_authorized';
      const userId = User._id;
      const sign = '9172ee1619aa404f4904e9b2993ba7cc1783d6880aa170cd9c0531232ee5de64';
      const refno = Buffer.from(paymentProviderId, 'hex').toString('base64');
      const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        duplex: 'half',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=12424123412,s0=${sign}WRONG`,
        },
        body: `{"card":{"3D":{"authenticationResponse":"D"},"alias":"70119122433810042","expiryMonth":"12","expiryYear":"21","info":{"brand":"VISA CREDIT","country":"GB","issuer":"DATATRANS","type":"credit","usage":"consumer"},"masked":"424242xxxxxx4242"},"currency":"${currency}","detail":{"authorize":{"acquirerAuthorizationCode":"100055"}},"history":[{"action":"init","date":"2021-09-03T08:00:32Z","ip":"212.232.234.26","source":"api","success":true},{"action":"authorize","date":"2021-09-03T08:00:55Z","ip":"212.232.234.26","source":"redirect","success":true}],"language":"de","paymentMethod":"VIS","refno":"${refno}","refno2":"${userId}","status":"authorized","transactionId":"${transactionId}","type":"card_check"}`,
      });

      assert.strictEqual(result.status, 403);
    });

    test('refuses a malformed signature header', async () => {
      for (const signature of ['t=12424123412', 's0', ',,']) {
        const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'datatrans-signature': signature },
          body: '{"status":"authorized","type":"payment"}',
        });
        assert.strictEqual(result.status, 403);
      }
    });

    test('mocks ingress accepted payment webhook call with diff amount', async () => {
      const orderPaymentId = '1111112222';
      const transactionId = 'payment_authorized_low_amount';
      const userId = User._id;
      const sign = '28f99091d4fc5859dabfff335eb07e06e00b0ca53775816d329ba88c17b1a36e';
      const refno = Buffer.from(orderPaymentId, 'hex').toString('base64');

      const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        duplex: 'half',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=12424123412,s0=${sign}`,
        },
        body: `{"card":{"3D":{"authenticationResponse":"D"},"alias":"70119122433810042","expiryMonth":"12","expiryYear":"21","info":{"brand":"VISA CREDIT","country":"GB","issuer":"DATATRANS","type":"credit","usage":"consumer"},"masked":"424242xxxxxx4242"},"currency": "${currency}","detail":{"authorize":{"acquirerAuthorizationCode":"100055", "amount": ${amount}}},"history":[{"action":"init","date":"2021-09-03T08:00:32Z","ip":"212.232.234.26","source":"api","success":true},{"action":"authorize","date":"2021-09-03T08:00:55Z","ip":"212.232.234.26","source":"redirect","success":true}],"language":"de","paymentMethod":"VIS","refno":"${refno}","refno2":"${userId}","status":"authorized","transactionId":"${transactionId}","type":"payment"}`,
      });

      assert.strictEqual(result.status, 200);
      assert.deepStrictEqual(await result.json(), {
        success: false,
        message: 'payment released: Payment cancelled server-side because of amount missmatch',
      });
    });
    test('mocks ingress accepted payment webhook call with correct currency/amount', async () => {
      const orderPaymentId = '1111112222';
      const transactionId = 'payment_authorized';
      const userId = User._id;
      const sign = 'a146037afae54a78b61865b9c2bb38a60c687692833a1388a03176574cb2a004';
      const refno = Buffer.from(orderPaymentId, 'hex').toString('base64');
      const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        duplex: 'half',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=12424123412,s0=${sign}`,
        },
        body: `{"card":{"3D":{"authenticationResponse":"D"},"alias":"70119122433810042","expiryMonth":"12","expiryYear":"21","info":{"brand":"VISA CREDIT","country":"GB","issuer":"DATATRANS","type":"credit","usage":"consumer"},"masked":"424242xxxxxx4242"},"currency": "${currency}","detail":{"authorize":{"acquirerAuthorizationCode":"100055", "amount": ${amount}}},"history":[{"action":"init","date":"2021-09-03T08:00:32Z","ip":"212.232.234.26","source":"api","success":true},{"action":"authorize","date":"2021-09-03T08:00:55Z","ip":"212.232.234.26","source":"redirect","success":true}],"language":"de","paymentMethod":"VIS","refno":"${refno}","refno2":"${userId}","status":"authorized","transactionId":"${transactionId}","type":"payment"}`,
      });

      assert.strictEqual(result.status, 200);

      const order = await db.collection('orders').findOne({ _id: 'datatrans-order' });
      assert.strictEqual(order.status, 'CONFIRMED');

      const orderPayment = await db.collection('order_payments').findOne({ _id: orderPaymentId });
      assert.strictEqual(orderPayment.status, 'PAID');
    });
  });

  test.describe('Webhook for a payment that can no longer pay its order', () => {
    const deliver = async (orderPaymentId, transactionId) => {
      const body = JSON.stringify({
        transactionId,
        type: 'payment',
        status: 'authorized',
        currency,
        refno: Buffer.from(orderPaymentId, 'hex').toString('base64'),
        refno2: User._id,
        detail: { authorize: { amount: 30000 } },
      });
      const timestamp = `${Date.now()}`;
      const sign = createHmac('sha256', Buffer.from(process.env.DATATRANS_SIGN_KEY, 'hex'))
        .update(timestamp + body)
        .digest('hex');
      const response = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=${timestamp},s0=${sign}`,
        },
        body,
      });
      return { status: response.status, body: await response.json() };
    };

    const holdTicket = async (fetchAs, orderNumber) => {
      const { data, errors } = await fetchAs({
        query: /* GraphQL */ `
          mutation holdTicket($orderNumber: String!) {
            createCart(orderNumber: $orderNumber) {
              _id
            }
          }
        `,
        variables: { orderNumber },
      });
      assert.strictEqual(errors, undefined);
      const orderId = data.createCart._id;
      const { data: added } = await fetchAs({
        query: /* GraphQL */ `
          mutation addTicket($orderId: ID!) {
            addCartProduct(orderId: $orderId, productId: "datatrans-ticket") {
              _id
            }
            updateCart(
              orderId: $orderId
              paymentProviderId: "d4d4d4d4d4"
              contact: { emailAddress: "buyer@example.com" }
              billingAddress: { firstName: "Ada", lastName: "Lovelace", countryCode: "CH" }
            ) {
              payment {
                _id
              }
            }
          }
        `,
        variables: { orderId },
      });
      return { orderId, orderPaymentId: added.updateCart.payment._id };
    };

    test('voids the authorization when the tickets sold out meanwhile', async () => {
      await db.collection('products').insertOne({
        ...SimpleProduct,
        _id: 'datatrans-ticket',
        type: 'TOKENIZED_PRODUCT',
        slugs: ['datatrans-ticket'],
        tokenization: { contractStandard: 'ERC721', supply: 1 },
      });
      const { orderId, orderPaymentId } = await holdTicket(graphqlFetch, 'datatrans-sold-out');
      await db
        .collection('token_reservations')
        .updateOne(
          { _id: 'datatrans-ticket', 'reservations.orderId': orderId },
          { $set: { 'reservations.$.expires': new Date(Date.now() - 1000) } },
        );
      await holdTicket(createLoggedInGraphqlFetch(ADMIN_TOKEN), 'datatrans-sold-out-competitor');

      const { status, body } = await deliver(orderPaymentId, 'payment_authorized');
      assert.strictEqual(status, 200);
      assert.deepStrictEqual(body, {
        success: false,
        message: 'payment released: Not enough units of datatrans-ticket left',
      });
      assert.strictEqual((await db.collection('orders').findOne({ _id: orderId })).status, null);
    });

    test('voids the authorization when the cart switched its payment', async () => {
      await db.collection('order_payments').insertOne({
        ...SimplePayment,
        _id: 'da7a000001',
        paymentProviderId: 'd4d4d4d4d4',
        orderId: 'datatrans-switched',
      });
      await db.collection('orders').insertOne({
        ...SimpleOrder,
        _id: 'datatrans-switched',
        orderNumber: 'datatrans-switched',
        paymentId: SimplePayment._id,
      });

      const { status, body } = await deliver('da7a000001', 'payment_authorized');
      assert.strictEqual(status, 200);
      assert.deepStrictEqual(body, {
        success: false,
        message: 'payment released: The selected order payment has changed',
      });
    });

    test('does not void a transaction of another order payment', async () => {
      await db.collection('order_payments').insertOne({
        ...SimplePayment,
        _id: 'da7a000005',
        paymentProviderId: 'd4d4d4d4d4',
        orderId: 'datatrans-switched-foreign',
      });
      await db.collection('orders').insertOne({
        ...SimpleOrder,
        _id: 'datatrans-switched-foreign',
        orderNumber: 'datatrans-switched-foreign',
        paymentId: SimplePayment._id,
      });

      const { status } = await deliver('da7a000005', 'payment_other_order_payment');
      assert.strictEqual(status, 200);
    });

    test('voids a second authorization for an order that is already paid', async () => {
      await db.collection('order_payments').insertOne({
        ...SimplePayment,
        _id: 'da7a000002',
        paymentProviderId: 'd4d4d4d4d4',
        orderId: 'datatrans-paid',
        status: 'PAID',
        transactionId: 'payment_authorized',
      });
      await db.collection('orders').insertOne({
        ...SimpleOrder,
        _id: 'datatrans-paid',
        orderNumber: 'datatrans-paid',
        paymentId: 'da7a000002',
        status: 'CONFIRMED',
      });

      const { status, body } = await deliver('da7a000002', 'payment_authorized_low_amount');
      assert.strictEqual(status, 200);
      assert.deepStrictEqual(body, {
        success: false,
        message: 'payment released: it did not pay order datatrans-paid',
      });
    });
  });

  test.describe('Transactions the shopper sends', () => {
    test('pay with the transaction id that Datatrans reports, not the one sent', async () => {
      await db.collection('order_payments').insertOne({
        ...SimplePayment,
        _id: 'da7a000003',
        paymentProviderId: 'd4d4d4d4d4',
        orderId: 'datatrans-array',
      });
      await db.collection('order_positions').insertOne({
        ...SimplePosition,
        _id: 'datatrans-array-position',
        orderId: 'datatrans-array',
      });
      await db.collection('orders').insertOne({
        ...SimpleOrder,
        _id: 'datatrans-array',
        orderNumber: 'datatrans-array',
        paymentId: 'da7a000003',
      });

      const { errors } = await graphqlFetch({
        query: `mutation ($paymentContext: JSON) {
          checkoutCart(orderId: "datatrans-array", paymentContext: $paymentContext) { _id }
        }`,
        variables: { paymentContext: { transactionId: ['payment_authorized_array'] } },
      });
      assert.strictEqual(errors, undefined);
      const { transactionId } = await db.collection('order_payments').findOne({ _id: 'da7a000003' });
      assert.strictEqual(transactionId, 'payment_authorized_array');
    });

    test('an order whose transaction was cancelled or never authorized cannot be confirmed', async () => {
      for (const [orderPaymentId, transactionId] of [
        ['da7a000004', 'payment_canceled'],
        ['da7a000006', 'payment_authenticated'],
      ]) {
        const orderId = `datatrans-${transactionId}`;
        await db.collection('order_payments').insertOne({
          ...SimplePayment,
          _id: orderPaymentId,
          paymentProviderId: 'd4d4d4d4d4',
          orderId,
          status: 'PAID',
          transactionId,
        });
        await db.collection('orders').insertOne({
          ...SimpleOrder,
          _id: orderId,
          orderNumber: orderId,
          paymentId: orderPaymentId,
          status: 'PENDING',
        });

        const { errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
          query: `mutation { confirmOrder(orderId: "${orderId}") { _id } }`,
        });
        assert.strictEqual(errors?.[0]?.extensions?.code, 'OrderPaymentNotCapturableError');
        const { status } = await db.collection('orders').findOne({ _id: orderId });
        assert.strictEqual(status, 'PENDING');
      }
    });
  });

  test.describe('Checkout', () => {
    test('checkout with stored alias', async () => {
      const orderId = 'datatrans-stored-alias';
      const paymentProviderId = 'd4d4d4d4d4';
      const transactionId = 'card_check_authorized';
      const userId = User._id;
      const sign = '5118c93025fdb16a110cdde3aa7669422da320cfe9478e35b531f45c4619d4db';
      const refno = Buffer.from(paymentProviderId, 'hex').toString('base64');

      const result = await fetch(`${getServerBaseUrl()}/payment/datatrans/webhook`, {
        method: 'POST',
        duplex: 'half',
        headers: {
          'Content-Type': 'application/json',
          'datatrans-signature': `t=12424123412,s0=${sign}`,
        },
        body: `{"card":{"3D":{"authenticationResponse":"D"},"alias":"70119122433810042","expiryMonth":"12","expiryYear":"21","info":{"brand":"VISA CREDIT","country":"GB","issuer":"DATATRANS","type":"credit","usage":"consumer"},"masked":"424242xxxxxx4242"},"currency":"${currency}","detail":{"authorize":{"acquirerAuthorizationCode":"100055"}},"history":[{"action":"init","date":"2021-09-03T08:00:32Z","ip":"212.232.234.26","source":"api","success":true},{"action":"authorize","date":"2021-09-03T08:00:55Z","ip":"212.232.234.26","source":"redirect","success":true}],"language":"de","paymentMethod":"VIS","refno":"${refno}","refno2":"${userId}","status":"authorized","transactionId":"${transactionId}","type":"card_check"}`,
      });
      assert.strictEqual(result.status, 200);
      const { data: { me } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            me {
              paymentCredentials {
                _id
                user {
                  _id
                }
                paymentProvider {
                  _id
                }
                meta
                token
                isValid
                isPreferred
              }
            }
          }
        `,
      });

      assert.partialDeepStrictEqual(me?.paymentCredentials?.[0], {
        user: { _id: 'user' },
        paymentProvider: { _id: 'd4d4d4d4d4' },
        meta: {
          info: { masked: '424242xxxxxx4242' },
          objectKey: 'card',
          paymentMethod: 'VIS',
          currency: 'CHF',
          language: 'de',
          type: 'card_check',
        },
        isValid: false,
        isPreferred: true,
      });

      const credentials = me?.paymentCredentials?.[0];

      const { data, errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addAndCheckout($orderId: ID!, $productId: ID!, $paymentContext: JSON) {
            emptyCart(orderId: $orderId) {
              _id
            }
            addCartProduct(orderId: $orderId, productId: $productId) {
              _id
            }
            updateCart(orderId: $orderId, paymentProviderId: "d4d4d4d4d4") {
              _id
              status
            }
            checkoutCart(orderId: $orderId, paymentContext: $paymentContext) {
              _id
              status
            }
          }
        `,
        variables: {
          orderId,
          productId: 'simpleproduct',
          paymentContext: {
            paymentCredentials: credentials,
          },
        },
      });
      assert.strictEqual(errors, undefined);
      const { addCartProduct, updateCart, checkoutCart } = data;
      assert.ok(addCartProduct);
      assert.partialDeepStrictEqual(updateCart, {
        _id: orderId,
        status: 'OPEN',
      });
      assert.partialDeepStrictEqual(checkoutCart, {
        _id: orderId,
        status: 'CONFIRMED',
      });
    });
    test('checkout with preferred alias', async () => {
      const orderId = 'datatrans-preferred-alias';
      const { data, errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addAndCheckout($orderId: ID!, $productId: ID!) {
            emptyCart(orderId: $orderId) {
              _id
            }
            addCartProduct(orderId: $orderId, productId: $productId) {
              _id
            }
            updateCart(orderId: $orderId, paymentProviderId: "d4d4d4d4d4") {
              _id
              status
            }
            checkoutCart(orderId: $orderId) {
              _id
              status
            }
          }
        `,
        variables: {
          orderId,
          productId: 'simpleproduct',
        },
      });
      assert.strictEqual(errors, undefined);
      const { addCartProduct, updateCart, checkoutCart } = data;
      assert.ok(addCartProduct);
      assert.partialDeepStrictEqual(updateCart, {
        _id: orderId,
        status: 'OPEN',
      });
      assert.partialDeepStrictEqual(checkoutCart, {
        _id: orderId,
        status: 'CONFIRMED',
      });
    });
    test('refuses a transaction authorized for another order payment', async () => {
      const orderId = 'datatrans-foreign-transaction';
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addAndCheckout($orderId: ID!, $productId: ID!, $paymentContext: JSON) {
            emptyCart(orderId: $orderId) {
              _id
            }
            addCartProduct(orderId: $orderId, productId: $productId) {
              _id
            }
            updateCart(orderId: $orderId, paymentProviderId: "d4d4d4d4d4") {
              _id
            }
            checkoutCart(orderId: $orderId, paymentContext: $paymentContext) {
              _id
              status
            }
          }
        `,
        variables: {
          orderId,
          productId: 'simpleproduct',
          paymentContext: { transactionId: 'payment_alias_authorized' },
        },
      });
      assert.strictEqual(errors?.[0]?.extensions?.code, 'OrderCheckoutError');
      const orderPayment = await db.collection('order_payments').findOne({ orderId });
      assert.notStrictEqual(orderPayment.status, 'PAID');
    });
  });

  test('refuses to register a card check under a different Datatrans provider', async () => {
    const provider = await db.collection('payment-providers').findOne({ _id: 'd4d4d4d4d4' });
    await db.collection('payment-providers').insertOne({ ...provider, _id: 'ababababab' });
    const { data, errors } = await graphqlFetch({
      query:
        'mutation { registerPaymentCredentials(paymentProviderId: "ababababab", transactionContext: { transactionId: "card_check_authorized" }) { _id } }',
    });
    assert.strictEqual(errors, undefined, JSON.stringify(errors));
    assert.strictEqual(data.registerPaymentCredentials, null);
  });

  test('registerPaymentCredentials refuses a transaction of another user', async () => {
    const { data, errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
      query: /* GraphQL */ `
        mutation register($transactionContext: JSON!) {
          registerPaymentCredentials(
            paymentProviderId: "d4d4d4d4d4"
            transactionContext: $transactionContext
          ) {
            _id
          }
        }
      `,
      variables: { transactionContext: { transactionId: 'card_check_authorized' } },
    });
    assert.strictEqual(errors, undefined, JSON.stringify(errors));
    assert.strictEqual(data.registerPaymentCredentials, null);
    const adminCredentials = await db
      .collection('payment_credentials')
      .countDocuments({ userId: 'admin', paymentProviderId: 'd4d4d4d4d4' });
    assert.strictEqual(adminCredentials, 0);
  });
});
