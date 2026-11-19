import type { Stripe } from 'stripe';
import type { IOrderPricingSheet } from '@unchainedshop/core';
import type { Order, OrderPayment } from '@unchainedshop/core-orders';
import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:stripe');

const { STRIPE_SECRET, STRIPE_WEBHOOK_ENVIRONMENT, EMAIL_WEBSITE_NAME } = process.env;

export let stripe: Stripe;
const environment = STRIPE_WEBHOOK_ENVIRONMENT ?? null;

const settlementOptions = ['application_fee_amount', 'on_behalf_of', 'transfer_data', 'transfer_group'];

const shopperOptions = ({ payment_method_types, ...options }: Record<string, any>) => ({
  ...(payment_method_types && { allowed_payment_method_types: payment_method_types }),
  ...Object.fromEntries(Object.entries(options).filter(([key]) => !settlementOptions.includes(key))),
});

if (!STRIPE_SECRET) {
  logger.warn('STRIPE_SECRET is not set, skipping initialization');
} else {
  try {
    const { default: Stripe } = await import('stripe');
    stripe = new Stripe(STRIPE_SECRET, {
      apiVersion: '2026-10-28.endive',
    });
  } catch {
    logger.warn(`optional peer npm package 'stripe' not installed, stripe adapter will not work`);
  }
}

export const upsertCustomer = async ({ userId, name, email }): Promise<string> => {
  try {
    const { data } = await stripe.customers.search({ query: `metadata["userId"]:"${userId}"` });
    const existingCustomer = data[0];

    if (
      existingCustomer.name !== name ||
      existingCustomer.email !== email ||
      existingCustomer.metadata.environment !== environment
    ) {
      const updatedCustomer = await stripe.customers.update(existingCustomer.id, {
        metadata: {
          userId,
          environment,
        },
        name,
        email,
      });
      return updatedCustomer.id;
    }

    return existingCustomer.id;
  } catch {
    const customer = await stripe.customers.create({
      metadata: {
        userId,
        environment: STRIPE_WEBHOOK_ENVIRONMENT ?? null,
      },
      name,
      email,
    });
    return customer.id;
  }
};

export const createRegistrationIntent = async (
  {
    userId,
    name,
    email,
    paymentProviderId,
    descriptorPrefix,
  }: {
    userId: string;
    name: string;
    email: string;
    paymentProviderId: string;
    descriptorPrefix?: string;
  },
  options: Record<string, any> = {},
) => {
  const description =
    `${options?.description || descriptorPrefix || EMAIL_WEBSITE_NAME || 'Unchained'}`.trim();

  const setupIntent = await stripe.setupIntents.create({
    description,
    usage: 'off_session',
    ...shopperOptions(options),
    customer: await upsertCustomer({ userId, name, email }),
    metadata: {
      ...options.metadata,
      userId,
      paymentProviderId,
      environment,
    },
  });
  return setupIntent;
};

export const createOrderPaymentIntent = async (
  {
    userId,
    name,
    email,
    order,
    orderPayment,
    pricing,
    descriptorPrefix,
    customer,
  }: {
    userId: string;
    name: string;
    email: string;
    order: Order;
    orderPayment: OrderPayment;
    pricing: IOrderPricingSheet;
    descriptorPrefix?: string;
    customer?: string;
  },
  options: Record<string, any> = {},
) => {
  const description =
    `${options?.description || descriptorPrefix || EMAIL_WEBSITE_NAME || 'Unchained'}`.trim();

  const { currencyCode, amount } = pricing.total({ useNetPrice: false });

  const paymentIntent = await stripe.paymentIntents.create({
    description,
    statement_descriptor_suffix: `${order._id.substring(0, 4)}..${order._id.substring(order._id.length - 4)}`,
    setup_future_usage: 'off_session', // Verify your integration in this guide by including this parameter
    receipt_email: order.contact?.emailAddress,
    ...shopperOptions(options),
    amount: Math.round(amount),
    currency: currencyCode.toLowerCase(),
    customer: customer || (await upsertCustomer({ userId, name, email })),
    metadata: {
      ...options.metadata,
      orderPaymentId: orderPayment._id,
      orderId: order._id,
      userId,
      environment,
    },
  });
  return paymentIntent;
};
