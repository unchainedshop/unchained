import test from 'node:test';
import assert from 'node:assert';
import Stripe from 'stripe';
import { stripeWebhookPath } from '@unchainedshop/plugins/payment/stripe';
import { createLoggedInGraphqlFetch, disconnect, setupDatabase, getServerBaseUrl } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import { SimplePaymentProvider } from './seeds/payments.js';
import { PickupDeliveryProvider } from './seeds/deliveries.js';
import { SimpleOrder, SimplePosition, SimplePayment, SimpleDelivery } from './seeds/orders.js';
import { SimpleProduct } from './seeds/products.js';

const { STRIPE_SECRET } = process.env;
const configuredEndpointSecret = process.env.STRIPE_ENDPOINT_SECRET;
const stripeEndpointSecret = configuredEndpointSecret || 'whsec_unchained_integration_test';
const ticketIds = ['stripe-ticket-refund', 'stripe-ticket-void'];

let db;
let graphqlFetch;

test.describe('Plugins: Stripe Payments', async () => {
  if (STRIPE_SECRET) {
    test.before(async () => {
      process.env.STRIPE_ENDPOINT_SECRET = stripeEndpointSecret;
      [db] = await setupDatabase();
      graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);

      await db.collection('payment-providers').findOrInsertOne({
        ...SimplePaymentProvider,
        _id: 'stripe-payment-provider',
        adapterKey: 'shop.unchained.payment.stripe',
        type: 'GENERIC',
        configuration: [{ key: 'descriptorPrefix', value: 'Book Shop' }],
      });

      await db.collection('order_payments').findOrInsertOne({
        ...SimplePayment,
        _id: 'stripe-payment',
        paymentProviderId: 'stripe-payment-provider',
        orderId: 'stripe-order',
      });
      await db.collection('order_positions').findOrInsertOne({
        ...SimplePosition,
        _id: 'stripe-order-position',
        orderId: 'stripe-order',
      });

      await db.collection('orders').findOrInsertOne({
        ...SimpleOrder,
        _id: 'stripe-order',
        orderNumber: 'stripe',
        paymentId: 'stripe-payment',
      });

      await db.collection('order_payments').findOrInsertOne({
        ...SimplePayment,
        _id: 'stripe-payment2',
        paymentProviderId: 'stripe-payment-provider',
        orderId: 'stripe-order2',
      });

      await db.collection('order_positions').findOrInsertOne({
        ...SimplePosition,
        _id: 'stripe-order-position2',
        orderId: 'stripe-order2',
      });

      await db.collection('orders').findOrInsertOne({
        ...SimpleOrder,
        _id: 'stripe-order2',
        orderNumber: 'stripe2',
        paymentId: 'stripe-payment2',
        calculation: [
          {
            category: 'ITEMS',
            amount: 32145,
          },
          { category: 'TAXES', amount: 0 },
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

      await db.collection('payment-providers').findOrInsertOne({
        ...SimplePaymentProvider,
        _id: 'stripe-manual-payment-provider',
        adapterKey: 'shop.unchained.payment.stripe',
        type: 'GENERIC',
        configuration: [{ key: 'captureMethod', value: 'manual' }],
      });
      for (const [index, paymentProviderId, pickUp] of [
        [3, 'stripe-payment-provider'],
        [4, 'stripe-manual-payment-provider'],
        [5, 'stripe-manual-payment-provider', true],
        [6, 'stripe-payment-provider', true],
        [7, 'stripe-manual-payment-provider', true],
        [8, 'stripe-payment-provider'],
        [9, 'stripe-payment-provider'],
        [10, 'stripe-payment-provider'],
        [11, 'stripe-manual-payment-provider'],
        [12, 'stripe-payment-provider'],
        [13, 'stripe-payment-provider'],
        [14, 'stripe-payment-provider'],
        [15, 'stripe-payment-provider'],
        [16, 'stripe-payment-provider', true],
      ]) {
        const orderId = `stripe-order${index}`;
        const deliveryId = pickUp ? `stripe-pickup-delivery${index}` : SimpleOrder.deliveryId;
        if (pickUp) {
          await db.collection('order_deliveries').findOrInsertOne({
            ...SimpleDelivery,
            _id: deliveryId,
            orderId,
            deliveryProviderId: PickupDeliveryProvider._id,
          });
        }
        await db.collection('order_payments').findOrInsertOne({
          ...SimplePayment,
          _id: `stripe-payment${index}`,
          paymentProviderId,
          orderId,
        });
        await db.collection('order_positions').findOrInsertOne({
          ...SimplePosition,
          _id: `stripe-order-position${index}`,
          orderId,
        });
        await db.collection('orders').findOrInsertOne({
          ...SimpleOrder,
          _id: orderId,
          orderNumber: `stripe${index}`,
          paymentId: `stripe-payment${index}`,
          deliveryId,
        });
      }
      for (const productId of ticketIds) {
        await db.collection('products').findOrInsertOne({
          ...SimpleProduct,
          _id: productId,
          type: 'TOKENIZED_PRODUCT',
          slugs: [productId],
          tokenization: { contractStandard: 'ERC721', supply: 1 },
        });
      }
    });

    test.after(async () => {
      const soldOutOrderIds = (
        await db
          .collection('orders')
          .find({ orderNumber: /^stripe-sold-out/ })
          .toArray()
      ).map(({ _id }) => _id);
      for (const collection of ['order_positions', 'order_payments', 'order_deliveries']) {
        await db.collection(collection).deleteMany({ orderId: { $in: soldOutOrderIds } });
      }
      await db.collection('orders').deleteMany({ _id: { $in: soldOutOrderIds } });
      await db.collection('products').deleteMany({ _id: { $in: ticketIds } });
      await db.collection('token_reservations').deleteMany({ _id: { $in: ticketIds } });
      if (configuredEndpointSecret) {
        process.env.STRIPE_ENDPOINT_SECRET = configuredEndpointSecret;
      } else {
        delete process.env.STRIPE_ENDPOINT_SECRET;
      }
      await disconnect();
    });

    test.describe('Mutation.signPaymentProviderForCredentialRegistration (Stripe)', async () => {
      let idAndSecret;
      test('Request a new client secret for the purpose of registration', async () => {
        const { data: { signPaymentProviderForCredentialRegistration } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation signPaymentProviderForCredentialRegistration(
              $paymentProviderId: ID!
              $transactionContext: JSON
            ) {
              signPaymentProviderForCredentialRegistration(
                paymentProviderId: $paymentProviderId
                transactionContext: $transactionContext
              )
            }
          `,
          variables: {
            paymentProviderId: 'stripe-payment-provider',
            transactionContext: {
              payment_method: 'pm_card_visa',
              allowed_payment_method_types: ['card'],
            },
          },
        });

        assert.ok(signPaymentProviderForCredentialRegistration);
        assert.notStrictEqual(signPaymentProviderForCredentialRegistration, '');
        assert.notStrictEqual(signPaymentProviderForCredentialRegistration, null);
        assert.notStrictEqual(signPaymentProviderForCredentialRegistration, undefined);
        idAndSecret = signPaymentProviderForCredentialRegistration.split('_secret_');
      });

      test('Confirm the setup intent', async () => {
        const stripe = new Stripe(STRIPE_SECRET);

        const confirmedIntent = await stripe.setupIntents.confirm(idAndSecret[0], {
          return_url: getServerBaseUrl(),
          use_stripe_sdk: true,
          payment_method: 'pm_card_visa',
        });

        assert.deepStrictEqual(confirmedIntent.status, 'succeeded');

        const { data: { registerPaymentCredentials } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation register($paymentProviderId: ID!, $transactionContext: JSON!) {
              registerPaymentCredentials(
                transactionContext: $transactionContext
                paymentProviderId: $paymentProviderId
              ) {
                _id
                token
                isValid
                isPreferred
              }
            }
          `,
          variables: {
            paymentProviderId: confirmedIntent.metadata.paymentProviderId,
            transactionContext: {
              setupIntentId: confirmedIntent.id,
            },
          },
        });

        assert.partialDeepStrictEqual(registerPaymentCredentials, {
          isValid: true,
          isPreferred: true,
        });
      });

      test('checkout with stored alias', async () => {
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
        const credentials = me?.paymentCredentials?.[0];

        assert.partialDeepStrictEqual(credentials, {
          isPreferred: true,
          isValid: true,
          meta: {
            usage: 'off_session',
          },
          paymentProvider: { _id: 'stripe-payment-provider' },
          user: { _id: 'user' },
        });

        const { data } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation addAndCheckout(
              $orderId: ID!
              $productId: ID!
              $paymentContext: JSON
              $paymentProviderId: ID
            ) {
              addCartProduct(orderId: $orderId, productId: $productId) {
                _id
              }
              updateCart(orderId: $orderId, paymentProviderId: $paymentProviderId) {
                _id
                status
                payment {
                  provider {
                    _id
                  }
                }
              }
              checkoutCart(orderId: $orderId, paymentContext: $paymentContext) {
                _id
                status
              }
            }
          `,
          variables: {
            orderId: 'simple-order',
            productId: 'simpleproduct',
            paymentProviderId: 'stripe-payment-provider',
            paymentContext: {
              paymentCredentials: credentials,
            },
          },
        });

        const { addCartProduct, updateCart, checkoutCart } = data;

        assert.ok(addCartProduct);
        assert.partialDeepStrictEqual(updateCart, {
          _id: 'simple-order',
          status: 'OPEN',
          payment: {
            provider: {
              _id: 'stripe-payment-provider',
            },
          },
        });
        assert.partialDeepStrictEqual(checkoutCart, {
          status: 'CONFIRMED',
        });
      });
    });

    test.describe('Mutation.signPaymentProviderForCheckout (Stripe)', async () => {
      let idAndSecret;
      test('Request a new client secret', async () => {
        const { data: { signPaymentProviderForCheckout } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation signPaymentProviderForCheckout($transactionContext: JSON, $orderPaymentId: ID!) {
              signPaymentProviderForCheckout(
                orderPaymentId: $orderPaymentId
                transactionContext: $transactionContext
              )
            }
          `,
          variables: {
            orderPaymentId: 'stripe-payment',
            transactionContext: {},
          },
        });

        assert.ok(signPaymentProviderForCheckout);
        assert.notStrictEqual(signPaymentProviderForCheckout, '');
        assert.notStrictEqual(signPaymentProviderForCheckout, null);
        assert.notStrictEqual(signPaymentProviderForCheckout, undefined);
        idAndSecret = signPaymentProviderForCheckout.split('_secret_');
      });

      test('Confirm the payment and checkout the order', async () => {
        const stripe = new Stripe(STRIPE_SECRET);
        const confirmedIntent = await stripe.paymentIntents.confirm(idAndSecret[0], {
          return_url: getServerBaseUrl(),
          use_stripe_sdk: true,
          payment_method: 'pm_card_visa',
        });

        assert.deepStrictEqual(confirmedIntent.status, 'succeeded');

        const { data: { checkoutCart } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation checkout($orderId: ID, $paymentContext: JSON) {
              checkoutCart(orderId: $orderId, paymentContext: $paymentContext) {
                _id
                status
              }
            }
          `,
          variables: {
            orderId: 'stripe-order',
            paymentContext: {
              paymentIntentId: confirmedIntent.id,
            },
          },
        });
        assert.deepStrictEqual(checkoutCart, {
          _id: 'stripe-order',
          status: 'CONFIRMED',
        });
        const orderPayment = await db
          .collection('order_payments')
          .findOne({ orderId: 'stripe-order', status: 'PAID' });
        assert.strictEqual(orderPayment.transactionId, confirmedIntent.id);
        assert.ok(!JSON.stringify(orderPayment).includes('client_secret'));
      });
    });

    test.describe('Stripe payment flows', async () => {
      let stripe;
      let adminGraphqlFetch;
      test.before(() => {
        stripe = new Stripe(STRIPE_SECRET);
        adminGraphqlFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
      });

      const sign = async (orderPaymentId, transactionContext = {}) => {
        const { data: { signPaymentProviderForCheckout } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation signPaymentProviderForCheckout($transactionContext: JSON, $orderPaymentId: ID!) {
              signPaymentProviderForCheckout(
                orderPaymentId: $orderPaymentId
                transactionContext: $transactionContext
              )
            }
          `,
          variables: { orderPaymentId, transactionContext },
        });
        return signPaymentProviderForCheckout.split('_secret_')[0];
      };

      const pay = (paymentIntentId, paymentMethod = 'pm_card_visa') =>
        stripe.paymentIntents.confirm(paymentIntentId, {
          return_url: getServerBaseUrl(),
          payment_method: paymentMethod,
        });

      const authorize = async (orderPaymentId, transactionContext) =>
        pay(await sign(orderPaymentId, transactionContext));

      const checkout = async (orderId, paymentIntentId) => {
        const { data, errors } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation checkout($orderId: ID, $paymentContext: JSON) {
              checkoutCart(orderId: $orderId, paymentContext: $paymentContext) {
                _id
                status
              }
            }
          `,
          variables: { orderId, paymentContext: { paymentIntentId } },
        });
        return data?.checkoutCart ?? { errors };
      };

      const confirmOrder = async (orderId) => {
        const { data, errors } = await adminGraphqlFetch({
          query: /* GraphQL */ `
            mutation confirmOrder($orderId: ID!) {
              confirmOrder(orderId: $orderId) {
                status
                payment {
                  status
                }
              }
            }
          `,
          variables: { orderId },
        });
        return data?.confirmOrder ?? { errors };
      };

      const rejectOrder = async (orderId) => {
        const { data, errors } = await adminGraphqlFetch({
          query: /* GraphQL */ `
            mutation rejectOrder($orderId: ID!) {
              rejectOrder(orderId: $orderId) {
                status
                payment {
                  status
                }
              }
            }
          `,
          variables: { orderId },
        });
        return data?.rejectOrder ?? { errors };
      };

      const deliver = async (type, paymentIntent) => {
        const payload = JSON.stringify({
          id: `evt_test_${Date.now()}`,
          object: 'event',
          type,
          data: { object: paymentIntent },
        });
        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': stripe.webhooks.generateTestHeaderString({
              payload,
              secret: process.env.STRIPE_ENDPOINT_SECRET,
            }),
          },
          body: payload,
        });
        return { status: response.status, body: await response.json() };
      };

      const orderStatus = async (orderId) =>
        (await db.collection('orders').findOne({ _id: orderId })).status;

      const holdTicket = async (fetchAs, orderNumber, productId) => {
        const {
          data: { createCart },
        } = await fetchAs({
          query: /* GraphQL */ `
            mutation createCart($orderNumber: String!) {
              createCart(orderNumber: $orderNumber) {
                _id
              }
            }
          `,
          variables: { orderNumber },
        });
        const { errors } = await fetchAs({
          query: /* GraphQL */ `
            mutation addCartProduct($orderId: ID!, $productId: ID!) {
              addCartProduct(orderId: $orderId, productId: $productId) {
                _id
              }
            }
          `,
          variables: { orderId: createCart._id, productId },
        });
        assert.strictEqual(errors, undefined);
        return createCart._id;
      };

      const sellOutWhilePaying = async (productId, paymentProviderId, eventType) => {
        const orderId = await holdTicket(graphqlFetch, `stripe-sold-out-${productId}`, productId);
        const {
          data: { updateCart },
        } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation updateCart($orderId: ID!, $paymentProviderId: ID!) {
              updateCart(
                orderId: $orderId
                paymentProviderId: $paymentProviderId
                contact: { emailAddress: "buyer@example.com" }
                billingAddress: {
                  firstName: "Ada"
                  lastName: "Lovelace"
                  addressLine: "Teststrasse 1"
                  postalCode: "8000"
                  city: "Zürich"
                  countryCode: "CH"
                }
              ) {
                payment {
                  _id
                }
              }
            }
          `,
          variables: { orderId, paymentProviderId },
        });
        const paymentIntentId = await sign(updateCart.payment._id);
        await db
          .collection('token_reservations')
          .updateOne(
            { _id: productId, 'reservations.orderId': orderId },
            { $set: { 'reservations.$.expires': new Date(Date.now() - 1000) } },
          );
        await holdTicket(adminGraphqlFetch, `stripe-sold-out-${productId}-competitor`, productId);

        const { status, body } = await deliver(eventType, await pay(paymentIntentId));
        assert.strictEqual(status, 200);
        assert.deepStrictEqual(body, {
          success: false,
          message: `payment released: Not enough units of ${productId} left`,
        });
        assert.strictEqual(await orderStatus(orderId), null);
        return stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] });
      };

      test('an authorization the shopper forces does not pay a provider that captures right away', async () => {
        const paymentIntent = await authorize('stripe-payment3', {
          payment_method_options: { card: { capture_method: 'manual' } },
        });
        assert.strictEqual(paymentIntent.status, 'requires_capture');

        const order = await checkout('stripe-order3', paymentIntent.id);
        assert.strictEqual(order.status, 'PENDING');
        const orderPayment = await db.collection('order_payments').findOne({ _id: 'stripe-payment3' });
        assert.notStrictEqual(orderPayment.status, 'PAID');

        const { body } = await deliver('payment_intent.amount_capturable_updated', paymentIntent);
        assert.match(body.message, /^payment released: it did not pay order /);
        assert.strictEqual((await stripe.paymentIntents.retrieve(paymentIntent.id)).status, 'canceled');
      });

      test('captureMethod manual captures the authorization when the order is confirmed', async () => {
        const paymentIntent = await authorize('stripe-payment4');
        assert.strictEqual(paymentIntent.status, 'requires_capture');

        const order = await checkout('stripe-order4', paymentIntent.id);
        assert.strictEqual(order.status, 'CONFIRMED');
        const { status } = await stripe.paymentIntents.retrieve(paymentIntent.id);
        assert.strictEqual(status, 'succeeded');
      });

      test('a lapsed authorization blocks the confirmation and a rejection releases the payment', async () => {
        const paymentIntent = await authorize('stripe-payment5');
        const order = await checkout('stripe-order5', paymentIntent.id);
        assert.strictEqual(order.status, 'PENDING');
        await stripe.paymentIntents.cancel(paymentIntent.id);

        const { errors } = await confirmOrder('stripe-order5');
        assert.strictEqual(errors?.[0]?.extensions?.code, 'OrderPaymentNotCapturableError');
        assert.strictEqual(await orderStatus('stripe-order5'), 'PENDING');
        assert.deepStrictEqual(await rejectOrder('stripe-order5'), {
          status: 'REJECTED',
          payment: { status: 'REFUNDED' },
        });
      });

      test('a payment refunded before the confirmation blocks it, and the rejection still works', async () => {
        const paymentIntent = await authorize('stripe-payment16');
        assert.strictEqual((await checkout('stripe-order16', paymentIntent.id)).status, 'PENDING');
        await stripe.refunds.create({ payment_intent: paymentIntent.id });

        const { errors } = await confirmOrder('stripe-order16');
        assert.strictEqual(errors?.[0]?.extensions?.code, 'OrderPaymentNotCapturableError');
        assert.strictEqual(await orderStatus('stripe-order16'), 'PENDING');
        assert.deepStrictEqual(await rejectOrder('stripe-order16'), {
          status: 'REJECTED',
          payment: { status: 'REFUNDED' },
        });
      });

      test('rejecting an order voids its authorization', async () => {
        const paymentIntent = await authorize('stripe-payment7');
        assert.strictEqual((await checkout('stripe-order7', paymentIntent.id)).status, 'PENDING');

        assert.deepStrictEqual(await rejectOrder('stripe-order7'), {
          status: 'REJECTED',
          payment: { status: 'REFUNDED' },
        });
        assert.strictEqual((await stripe.paymentIntents.retrieve(paymentIntent.id)).status, 'canceled');
      });

      test('rejecting an order refunds its captured payment', async () => {
        const paymentIntent = await authorize('stripe-payment6');
        assert.strictEqual(paymentIntent.status, 'succeeded');
        assert.strictEqual((await checkout('stripe-order6', paymentIntent.id)).status, 'PENDING');

        assert.deepStrictEqual(await rejectOrder('stripe-order6'), {
          status: 'REJECTED',
          payment: { status: 'REFUNDED' },
        });
        const { latest_charge: charge } = await stripe.paymentIntents.retrieve(paymentIntent.id, {
          expand: ['latest_charge'],
        });
        assert.strictEqual(charge.amount_refunded, paymentIntent.amount);
      });

      test('a refunded payment intent does not pay the order', async () => {
        const paymentIntent = await authorize('stripe-payment8');
        await stripe.refunds.create({ payment_intent: paymentIntent.id });

        const { errors } = await checkout('stripe-order8', paymentIntent.id);
        assert.strictEqual(
          errors?.[0]?.extensions?.detailMessage,
          'The payment intent has been refunded',
        );
        assert.strictEqual(await orderStatus('stripe-order8'), null);
      });

      test('a declined card leaves the cart open and paying again checks it out', async () => {
        const paymentIntentId = await sign('stripe-payment9');
        await assert.rejects(pay(paymentIntentId, 'pm_card_chargeDeclined'), { code: 'card_declined' });
        assert.strictEqual(await orderStatus('stripe-order9'), null);

        const { status, body } = await deliver('payment_intent.succeeded', await pay(paymentIntentId));
        assert.strictEqual(status, 200);
        assert.strictEqual(body.message, 'order CONFIRMED');
      });

      test('an order checked out before paying waits for the payment webhook, once', async () => {
        const paymentIntentId = await sign('stripe-payment10');
        assert.strictEqual((await checkout('stripe-order10', paymentIntentId)).status, 'PENDING');

        const paymentIntent = await pay(paymentIntentId);
        assert.strictEqual(
          (await deliver('payment_intent.succeeded', paymentIntent)).body.message,
          'order CONFIRMED',
        );
        assert.strictEqual(
          (await deliver('payment_intent.succeeded', paymentIntent)).body.message,
          'order already CONFIRMED',
        );
      });

      test('the authorization webhook checks out an order that captures on confirmation', async () => {
        const paymentIntent = await authorize('stripe-payment11');
        assert.strictEqual(paymentIntent.status, 'requires_capture');

        const { body } = await deliver('payment_intent.amount_capturable_updated', paymentIntent);
        assert.strictEqual(body.message, 'order CONFIRMED');
        assert.strictEqual((await stripe.paymentIntents.retrieve(paymentIntent.id)).status, 'succeeded');
      });

      test('signing accepts a transaction context of null', async () => {
        const { data, errors } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation sign($orderPaymentId: ID!, $paymentProviderId: ID!) {
              signPaymentProviderForCheckout(orderPaymentId: $orderPaymentId, transactionContext: null)
              signPaymentProviderForCredentialRegistration(
                paymentProviderId: $paymentProviderId
                transactionContext: null
              )
            }
          `,
          variables: {
            orderPaymentId: 'stripe-payment12',
            paymentProviderId: 'stripe-payment-provider',
          },
        });
        assert.strictEqual(errors, undefined);
        assert.match(data.signPaymentProviderForCheckout, /_secret_/);
        assert.match(data.signPaymentProviderForCredentialRegistration, /_secret_/);
      });

      test('a payment for tickets that sold out meanwhile is refunded', async () => {
        const paymentIntent = await sellOutWhilePaying(
          'stripe-ticket-refund',
          'stripe-payment-provider',
          'payment_intent.succeeded',
        );
        assert.strictEqual(paymentIntent.latest_charge.amount_refunded, paymentIntent.amount);
      });

      test('an authorization for tickets that sold out meanwhile is voided', async () => {
        const paymentIntent = await sellOutWhilePaying(
          'stripe-ticket-void',
          'stripe-manual-payment-provider',
          'payment_intent.amount_capturable_updated',
        );
        assert.strictEqual(paymentIntent.status, 'canceled');
      });

      const isRefunded = async (paymentIntentId) => {
        const { amount, latest_charge: charge } = await stripe.paymentIntents.retrieve(paymentIntentId, {
          expand: ['latest_charge'],
        });
        return charge.amount_refunded === amount;
      };

      test('a payment for a cart whose total changed meanwhile is refunded', async () => {
        const paymentIntentId = await sign('stripe-payment13');
        await graphqlFetch({
          query: /* GraphQL */ `
            mutation addCartProduct($orderId: ID!, $productId: ID!) {
              addCartProduct(orderId: $orderId, productId: $productId) {
                _id
              }
            }
          `,
          variables: { orderId: 'stripe-order13', productId: SimpleProduct._id },
        });

        const { body } = await deliver('payment_intent.succeeded', await pay(paymentIntentId));
        assert.strictEqual(
          body.message,
          'payment released: The price has changed since the intent has been created',
        );
        assert.ok(await isRefunded(paymentIntentId));
        assert.strictEqual(await orderStatus('stripe-order13'), null);
      });

      test('a second payment for an order that is already paid is refunded', async () => {
        const first = await sign('stripe-payment14');
        const second = await sign('stripe-payment14');
        assert.strictEqual(
          (await deliver('payment_intent.succeeded', await pay(first))).body.message,
          'order CONFIRMED',
        );

        const secondIntent = await pay(second);
        const { body } = await deliver('payment_intent.succeeded', secondIntent);
        assert.strictEqual(body.message, 'payment released: it did not pay order stripe-order14');
        assert.ok(await isRefunded(second));
        assert.ok(!(await isRefunded(first)));
        assert.strictEqual((await deliver('payment_intent.succeeded', secondIntent)).status, 200);
      });

      test('a payment for a cart that switched its payment provider is refunded', async () => {
        const paymentIntentId = await sign('stripe-payment15');
        await graphqlFetch({
          query: /* GraphQL */ `
            mutation updateCart($orderId: ID!, $paymentProviderId: ID!) {
              updateCart(orderId: $orderId, paymentProviderId: $paymentProviderId) {
                _id
              }
            }
          `,
          variables: { orderId: 'stripe-order15', paymentProviderId: SimplePaymentProvider._id },
        });

        const { body } = await deliver('payment_intent.succeeded', await pay(paymentIntentId));
        assert.strictEqual(body.message, 'payment released: The selected order payment has changed');
        assert.ok(await isRefunded(paymentIntentId));
      });
    });

    test.describe(`POST ${stripeWebhookPath} (Webhook)`, async () => {
      let stripe;
      test.before(() => {
        stripe = new Stripe(STRIPE_SECRET);
      });

      test('Handle payment_intent.succeeded webhook event successfully', async () => {
        const { data: { signPaymentProviderForCheckout } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation signPaymentProviderForCheckout($transactionContext: JSON, $orderPaymentId: ID!) {
              signPaymentProviderForCheckout(
                orderPaymentId: $orderPaymentId
                transactionContext: $transactionContext
              )
            }
          `,
          variables: {
            orderPaymentId: 'stripe-payment2',
            transactionContext: {},
          },
        });

        const idAndSecret = signPaymentProviderForCheckout.split('_secret_');

        const paymentIntent = await stripe.paymentIntents.confirm(idAndSecret[0], {
          return_url: getServerBaseUrl(),
          payment_method: 'pm_card_visa',
        });

        const webhookEvent = {
          id: `evt_test_${Date.now()}`,
          object: 'event',
          type: 'payment_intent.succeeded',
          data: {
            object: paymentIntent,
          },
        };

        const webhookSecret = process.env.STRIPE_ENDPOINT_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const payload = JSON.stringify(webhookEvent);
        const signature = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: webhookSecret,
          timestamp,
        });

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': signature,
          },
          body: payload,
        });

        const result = await response.json();
        assert.strictEqual(response.status, 200);
        assert.ok(result.message || result.orderId);
        assert.strictEqual(result.orderId, 'stripe-order2');

        const { data: { order } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            query getOrder($orderId: ID!) {
              order(orderId: $orderId) {
                _id
                status
              }
            }
          `,
          variables: {
            orderId: 'stripe-order2',
          },
        });

        assert.strictEqual(order.status, 'CONFIRMED');
        const orderPayment = await db
          .collection('order_payments')
          .findOne({ orderId: 'stripe-order2', status: 'PAID' });
        assert.strictEqual(orderPayment.transactionId, paymentIntent.id);
        assert.ok(!JSON.stringify(orderPayment).includes('client_secret'));
      });

      test('Return 400 when stripe-signature header is missing', async () => {
        const webhookEvent = {
          id: 'evt_test',
          type: 'payment_intent.succeeded',
          data: {
            object: {},
          },
        };

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(webhookEvent),
        });

        const result = await response.json();

        assert.strictEqual(response.status, 400);
        assert.ok(result.message.includes('stripe-signature'));
      });

      test('Return 400 when webhook signature is invalid', async () => {
        const webhookEvent = {
          id: 'evt_test',
          type: 'payment_intent.succeeded',
          data: {
            object: {},
          },
        };

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': 'invalid_signature',
          },
          body: JSON.stringify(webhookEvent),
        });

        const result = await response.json();

        assert.strictEqual(response.status, 400);
        assert.ok(result.message);
      });

      test('Return 200 with ignored flag for unsupported event type', async () => {
        const webhookEvent = {
          id: `evt_test_${Date.now()}`,
          object: 'event',
          type: 'customer.created',
          data: {
            object: {
              id: 'cus_test',
              metadata: {
                environment: process.env.STRIPE_WEBHOOK_ENVIRONMENT || '',
              },
            },
          },
        };

        const webhookSecret = process.env.STRIPE_ENDPOINT_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const payload = JSON.stringify(webhookEvent);
        const signature = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: webhookSecret,
          timestamp,
        });

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': signature,
          },
          body: payload,
        });

        const result = await response.json();

        assert.strictEqual(response.status, 200);
        assert.strictEqual(result.ignored, true);
        assert.ok(result.message.includes('Unhandled event type'));
      });

      test('Return 200 with ignored flag for mismatched environment', async () => {
        const webhookEvent = {
          id: `evt_test_${Date.now()}`,
          object: 'event',
          type: 'payment_intent.succeeded',
          data: {
            object: {
              id: 'pi_test',
              metadata: {
                environment: 'different_environment',
              },
            },
          },
        };

        const webhookSecret = process.env.STRIPE_ENDPOINT_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const payload = JSON.stringify(webhookEvent);
        const signature = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: webhookSecret,
          timestamp,
        });

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': signature,
          },
          body: payload,
        });

        const result = await response.json();

        assert.strictEqual(response.status, 200);
        assert.strictEqual(result.ignored, true);
        assert.ok(result.message.includes('Unhandled event environment'));
      });

      test('Return 500 when orderPayment not found for payment_intent.succeeded', async () => {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: 10000,
          currency: 'chf',
          payment_method: 'pm_card_visa',
          confirm: true,
          metadata: {
            orderPaymentId: 'non-existent-payment',
            orderId: 'non-existent-order',
            userId: 'user',
            environment: process.env.STRIPE_WEBHOOK_ENVIRONMENT || '',
          },
          return_url: getServerBaseUrl(),
          use_stripe_sdk: true,
        });

        const webhookEvent = {
          id: `evt_test_${Date.now()}`,
          object: 'event',
          type: 'payment_intent.succeeded',
          data: {
            object: paymentIntent,
          },
        };

        const webhookSecret = process.env.STRIPE_ENDPOINT_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const payload = JSON.stringify(webhookEvent);
        const signature = stripe.webhooks.generateTestHeaderString({
          payload,
          secret: webhookSecret,
          timestamp,
        });

        const response = await fetch(`${getServerBaseUrl()}${stripeWebhookPath}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'stripe-signature': signature,
          },
          body: payload,
        });

        const result = await response.json();

        assert.strictEqual(response.status, 500);
        assert.ok(result.message.includes('order payment not found'));
      });
    });
  } else {
    test('Secret not set', () => {
      /* */
    });
  }
});
