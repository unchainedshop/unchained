import { createLogger } from '@unchainedshop/logger';
import {
  stripe,
  createOrderPaymentIntent,
  createRegistrationIntent,
  releasePaymentIntent,
  stripeAmount,
} from './stripe.ts';
import { type IPaymentAdapter, PaymentAdapter, PaymentError } from '@unchainedshop/core';
import { orderTotal } from '../order-total.ts';

const logger = createLogger('unchained:stripe');

export const Stripe: IPaymentAdapter = {
  ...PaymentAdapter,

  key: 'shop.unchained.payment.stripe',
  label: 'Stripe',
  version: '2.0.0',

  typeSupported(type) {
    return type === 'GENERIC';
  },

  actions: (config, context) => {
    const { modules } = context;

    const descriptorPrefix = config.find(({ key }) => key === 'descriptorPrefix')?.value || '';
    const captureMethod =
      config.find(({ key }) => key === 'captureMethod')?.value === 'manual' ? 'manual' : undefined;

    const assertUserData = async (forcedUserId) => {
      const userId = forcedUserId || context?.userId;
      const user = await modules.users.findUserById(userId);
      if (!user) throw new Error('User not found');
      const email = modules.users.primaryEmail(user)?.address;
      const name = user.profile?.displayName || user.username || email;
      return {
        email,
        name,
        userId,
      };
    };
    const adapterActions = {
      ...PaymentAdapter.actions(config, context),

      configurationError() {
        if (!stripe) return PaymentError.INCOMPLETE_CONFIGURATION;
        return null;
      },

      isActive: () => {
        if (adapterActions.configurationError() === null) return true;
        return false;
      },

      isPayLaterAllowed() {
        return false;
      },

      validate: async ({ token }) => {
        const paymentMethod = await stripe.paymentMethods.retrieve(token);
        return !!paymentMethod;
      },

      register: async ({ setupIntentId }) => {
        if (!setupIntentId) {
          throw new Error('You have to provide a setupIntentId');
        }

        const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);
        if (
          setupIntent.status === 'succeeded' &&
          setupIntent.metadata?.userId === context.userId &&
          setupIntent.metadata?.paymentProviderId === context.paymentProvider._id
        ) {
          return {
            token: setupIntent.payment_method,
            customer: setupIntent.customer,
            // payment_method_options: setupIntent.payment_method_options,
            payment_method_types: setupIntent.payment_method_types,
            allowed_payment_method_types: setupIntent.allowed_payment_method_types,
            usage: setupIntent.usage,
          };
        }

        logger.warn('Registration declined', setupIntentId);
        return null;
      },

      sign: async (transactionContext) => {
        const { orderPayment, order, paymentProvider } = context;
        const { userId, name, email } = await assertUserData(order?.userId);
        if (orderPayment) {
          if (!order) throw new Error('order not found in context');
          const total = await orderTotal(order, modules);
          const paymentIntent = await createOrderPaymentIntent(
            { userId, name, email, order, orderPayment, total, descriptorPrefix, captureMethod },
            transactionContext ?? {},
          );
          return paymentIntent.client_secret;
        }

        const paymentIntent = await createRegistrationIntent(
          { userId, name, email, paymentProviderId: paymentProvider._id, descriptorPrefix },
          transactionContext ?? {},
        );
        return paymentIntent.client_secret;
      },

      charge: async ({ paymentIntentId, paymentCredentials }) => {
        if (!paymentIntentId && !paymentCredentials) {
          throw new Error('You have to provide paymentIntentId or paymentCredentials');
        }

        const { order, orderPayment } = context;

        if (!order) throw new Error('order not found in context');
        if (!orderPayment) throw new Error('orderPayment not found in context');

        const { userId, name, email } = await assertUserData(order?.userId);
        const total = await orderTotal(order, modules);

        const paymentIntentObject = paymentIntentId
          ? await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] })
          : await createOrderPaymentIntent(
              {
                userId,
                name,
                email,
                orderPayment,
                order,
                total,
                descriptorPrefix,
                customerId: paymentCredentials.meta?.customer,
                captureMethod,
              },
              {
                confirm: true,
                payment_method: paymentCredentials.token,
                allowed_payment_method_types: paymentCredentials.meta?.allowed_payment_method_types,
                // payment_method_options: paymentCredentials.meta?.payment_method_options, // eslint-disable-line
              },
            );

        if (
          paymentIntentObject.currency !== total.currencyCode.toLowerCase() ||
          paymentIntentObject.amount !== stripeAmount(total)
        ) {
          throw new Error('The price has changed since the intent has been created');
        }
        if (paymentIntentObject.metadata?.orderPaymentId !== orderPayment?._id) {
          throw new Error('The order payment is different from the initiating intent');
        }
        const latestCharge = paymentIntentObject.latest_charge;
        if (typeof latestCharge === 'object' && latestCharge?.amount_refunded) {
          throw new Error('The payment intent has been refunded');
        }

        const paidStatuses = captureMethod ? ['succeeded', 'requires_capture'] : ['succeeded'];
        if (paidStatuses.includes(paymentIntentObject.status)) {
          return {
            transactionId: paymentIntentObject.id,
            status: paymentIntentObject.status,
            paymentMethod: paymentIntentObject.payment_method,
          };
        }

        logger.info('Charge postponed because paymentIntent has wrong status', {
          orderPaymentId: paymentIntentObject.id,
        });

        return false;
      },

      confirm: async () => {
        const transactionId = context.orderPayment?.transactionId;
        if (!transactionId) return false;
        const paymentIntent = await stripe.paymentIntents.retrieve(transactionId, {
          expand: ['latest_charge'],
        });
        const latestCharge = paymentIntent.latest_charge;
        const refunded = typeof latestCharge === 'object' && Boolean(latestCharge?.amount_refunded);
        if (paymentIntent.status === 'succeeded' && !refunded) return false;
        if (paymentIntent.status !== 'requires_capture') {
          throw new Error(
            `Payment intent ${transactionId} can no longer be captured (${refunded ? 'refunded' : paymentIntent.status})`,
            { cause: PaymentError.NOT_CAPTURABLE },
          );
        }
        await stripe.paymentIntents.capture(
          transactionId,
          {},
          { idempotencyKey: `capture-${transactionId}` },
        );
        return true;
      },

      cancel: async () => {
        const transactionId = context.orderPayment?.transactionId;
        if (!transactionId) return false;
        const paymentIntent = await stripe.paymentIntents.retrieve(transactionId, {
          expand: ['latest_charge'],
        });
        const latestCharge = paymentIntent.latest_charge;
        if (paymentIntent.status === 'canceled') return true;
        if (typeof latestCharge === 'object' && latestCharge?.refunded) return true;
        if (!['succeeded', 'requires_capture'].includes(paymentIntent.status)) return false;
        await releasePaymentIntent(paymentIntent);
        return true;
      },
    };

    return adapterActions;
  },
};
