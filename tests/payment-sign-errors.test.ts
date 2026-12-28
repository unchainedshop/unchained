import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaymentDirector } from '@unchainedshop/core';
import { setupDatabase, createLoggedInGraphqlFetch } from './helpers.js';
import { USER_TOKEN } from './seeds/users.js';
import { GenericPaymentProvider } from './seeds/payments.js';
import { GenericPaymentOrderPayment } from './seeds/orders.js';

test.describe('Payment signing errors', () => {
  let graphqlFetch;

  const failingSign = (t) =>
    t.mock.method(PaymentDirector, 'actions', async () => ({
      sign: async () => {
        throw new Error('Provider down');
      },
    }));

  test.before(async () => {
    await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);
  });

  test('signPaymentProviderForCheckout keeps its message and passes the provider message as detail', async (t) => {
    failingSign(t);
    const { errors } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation SignForCheckout($orderPaymentId: ID) {
          signPaymentProviderForCheckout(orderPaymentId: $orderPaymentId)
        }
      `,
      variables: { orderPaymentId: GenericPaymentOrderPayment._id },
    });

    assert.equal(errors?.[0]?.message, 'Payment configuration invalid');
    assert.deepEqual(errors?.[0]?.extensions, {
      orderPaymentId: GenericPaymentOrderPayment._id,
      detailMessage: 'Provider down',
      code: 'OrderPaymentConfigurationError',
    });
  });

  test('signPaymentProviderForCredentialRegistration keeps its message and passes the provider message as detail', async (t) => {
    failingSign(t);
    const { errors } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation SignForRegistration($paymentProviderId: ID!) {
          signPaymentProviderForCredentialRegistration(paymentProviderId: $paymentProviderId)
        }
      `,
      variables: { paymentProviderId: GenericPaymentProvider._id },
    });

    assert.equal(errors?.[0]?.message, 'Payment configuration invalid');
    assert.deepEqual(errors?.[0]?.extensions, {
      paymentProviderId: GenericPaymentProvider._id,
      detailMessage: 'Provider down',
      code: 'OrderPaymentConfigurationError',
    });
  });
});
