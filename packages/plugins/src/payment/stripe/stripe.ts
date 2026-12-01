import type StripeClient from 'stripe';
import type { Order, OrderPayment } from '@unchainedshop/core-orders';
import { createLogger } from '@unchainedshop/logger';
import { isoCurrencyDecimals, scaleAmount } from '@unchainedshop/utils';
import type { OrderTotal } from '../order-total.ts';

const logger = createLogger('unchained:stripe');

const { STRIPE_SECRET, STRIPE_WEBHOOK_ENVIRONMENT, EMAIL_WEBSITE_NAME } = process.env;

export const STRIPE_API_VERSION = '2026-11-18.endive';
export const stripeEnvironment = STRIPE_WEBHOOK_ENVIRONMENT || '';

export let stripe: StripeClient;

if (STRIPE_SECRET) {
  try {
    const { default: Stripe } = await import('stripe');
    stripe = new Stripe(STRIPE_SECRET, { apiVersion: STRIPE_API_VERSION });
  } catch (error) {
    logger.warn(`optional peer npm package 'stripe' could not be initialized`, {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

const zeroDecimalCurrencies = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

export const stripeAmount = ({ currencyCode, amount, decimals }: OrderTotal) => {
  const code = currencyCode.toUpperCase();
  const stripeDecimals = zeroDecimalCurrencies.has(code) ? 0 : isoCurrencyDecimals(code) === 3 ? 3 : 2;
  return scaleAmount(amount, decimals, stripeDecimals);
};

const escapeSearchValue = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');

const metadataFrom = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};

const settlementFields = ['application_fee_amount', 'on_behalf_of', 'transfer_data', 'transfer_group'];

const withoutAuthoritativeFields = (options: Record<string, any>, authoritativeFields: string[]) => {
  const forwardedOptions = { ...options };
  for (const field of [...authoritativeFields, ...settlementFields]) delete forwardedOptions[field];
  return forwardedOptions;
};

export const upsertCustomer = async (
  {
    userId,
    name,
    email,
  }: {
    userId: string;
    name?: string;
    email?: string;
  },
  stripeClient: StripeClient = stripe,
): Promise<string> => {
  const { data } = await stripeClient.customers.search({
    query: `metadata["userId"]:"${escapeSearchValue(userId)}"`,
    limit: 1,
  });
  const existingCustomer = data[0];
  const metadata = { userId, environment: stripeEnvironment };

  if (!existingCustomer) {
    const customer = await stripeClient.customers.create({ metadata, name, email });
    return customer.id;
  }

  if (
    existingCustomer.name !== (name || null) ||
    existingCustomer.email !== (email || null) ||
    (existingCustomer.metadata.environment || '') !== stripeEnvironment
  ) {
    const updatedCustomer = await stripeClient.customers.update(existingCustomer.id, {
      metadata,
      name,
      email,
    });
    return updatedCustomer.id;
  }

  return existingCustomer.id;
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
    name?: string;
    email?: string;
    paymentProviderId: string;
    descriptorPrefix?: string;
  },
  options: Record<string, any> = {},
  stripeClient: StripeClient = stripe,
) => {
  const customer = await upsertCustomer({ userId, name, email }, stripeClient);
  const description =
    `${options.description || descriptorPrefix || EMAIL_WEBSITE_NAME || 'Unchained'}`.trim();
  const metadata = metadataFrom(options.metadata);
  const forwardedOptions = withoutAuthoritativeFields(options, [
    'customer',
    'description',
    'metadata',
    'usage',
  ]);

  return stripeClient.setupIntents.create({
    ...forwardedOptions,
    customer,
    description,
    metadata: {
      ...metadata,
      userId,
      paymentProviderId,
      environment: stripeEnvironment,
    },
    usage: 'off_session',
  });
};

export const createOrderPaymentIntent = async (
  {
    userId,
    name,
    email,
    order,
    orderPayment,
    total,
    descriptorPrefix,
    customerId,
    captureMethod,
  }: {
    userId: string;
    name?: string;
    email?: string;
    order: Order;
    orderPayment: OrderPayment;
    total: OrderTotal;
    descriptorPrefix?: string;
    customerId?: string;
    captureMethod?: 'manual';
  },
  options: Record<string, any> = {},
  stripeClient: StripeClient = stripe,
) => {
  const description =
    `${options.description || descriptorPrefix || EMAIL_WEBSITE_NAME || 'Unchained'}`.trim();
  const customer = customerId || (await upsertCustomer({ userId, name, email }, stripeClient));
  const { currencyCode } = total;
  const metadata = metadataFrom(options.metadata);
  const forwardedOptions = withoutAuthoritativeFields(options, [
    'amount',
    'capture_method',
    'currency',
    'customer',
    'description',
    'metadata',
    'receipt_email',
    'statement_descriptor_suffix',
  ]);

  return stripeClient.paymentIntents.create({
    setup_future_usage: 'off_session',
    ...forwardedOptions,
    amount: stripeAmount(total),
    currency: currencyCode.toLowerCase(),
    customer,
    ...(captureMethod && { capture_method: captureMethod }),
    description,
    receipt_email: order.contact?.emailAddress,
    metadata: {
      ...metadata,
      orderPaymentId: orderPayment._id,
      orderId: order._id,
      userId,
      environment: stripeEnvironment,
    },
  });
};

export const releasePaymentIntent = async (
  paymentIntent: StripeClient.PaymentIntent,
  stripeClient: StripeClient = stripe,
) => {
  if (paymentIntent.status === 'succeeded') {
    await stripeClient.refunds.create(
      { payment_intent: paymentIntent.id },
      { idempotencyKey: `refund-${paymentIntent.id}` },
    );
  } else {
    await stripeClient.paymentIntents.cancel(
      paymentIntent.id,
      {},
      { idempotencyKey: `cancel-${paymentIntent.id}` },
    );
  }
};
