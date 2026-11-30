import { createLogger, log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import { PaymentProviderType } from '@unchainedshop/core-payment';
import { OrderPaymentStatus } from '@unchainedshop/core-orders';
import {
  OrderPaymentConfigurationError,
  OrderPaymentNotFoundError,
  OrderPaymentTypeError,
  OrderWrongPaymentStatusError,
  PaymentProviderNotFoundError,
  ProductSoldOutError,
  UserNoCartError,
  mapServiceError,
  publicMessage,
} from '../../../errors.ts';
import { PaymentDirector } from '@unchainedshop/core';

const logger = createLogger('unchained:api');

export default async function signPaymentProviderForCheckout(
  root: never,
  params: { orderPaymentId: string; transactionContext: any },
  context: Context,
) {
  const { modules, services, userId } = context;
  const { orderPaymentId, transactionContext } = params;

  log(`mutation signPaymentProviderForCheckout ${orderPaymentId}`, {
    userId,
  });

  let orderPayment;

  if (orderPaymentId) {
    orderPayment = await modules.orders.payments.findOrderPayment({
      orderPaymentId,
    });
    if (!orderPayment) throw new OrderPaymentNotFoundError({ orderPaymentId });
  } else {
    const order = await modules.orders.cart({
      countryCode: context.countryCode,
      userId: userId!,
    });
    if (!order) throw new UserNoCartError({ userId });
    orderPayment =
      order.paymentId &&
      (await modules.orders.payments.findOrderPayment({
        orderPaymentId: order.paymentId,
      }));
    if (!orderPayment) throw new OrderPaymentNotFoundError({ orderPaymentId });
  }

  const provider = await modules.payment.paymentProviders.findProvider({
    paymentProviderId: orderPayment.paymentProviderId,
  });

  if (!provider) throw new PaymentProviderNotFoundError({ id: orderPayment.paymentProviderId });

  const providerType = provider?.type;

  if (providerType !== PaymentProviderType.GENERIC)
    throw new OrderPaymentTypeError({
      orderPaymentId,
      received: providerType,
      required: PaymentProviderType.GENERIC,
    });

  if (modules.orders.payments.normalizedStatus(orderPayment) !== OrderPaymentStatus.OPEN) {
    throw new OrderWrongPaymentStatusError({
      status: orderPayment.status,
    });
  }

  const order = await modules.orders.findOrder({ orderId: orderPayment.orderId });
  try {
    if (order) await services.orders.reserveOrderTokens(order, 'payment');
  } catch (error) {
    throw mapServiceError(error, { ProductSoldOutError });
  }

  try {
    const actions = await PaymentDirector.actions(
      provider,
      {
        userId,
        orderPayment,
        transactionContext,
      },
      context,
    );
    const sign = await actions.sign();

    return sign;
  } catch (error) {
    logger.error(error, { userId, orderPaymentId });
    throw new OrderPaymentConfigurationError({ orderPaymentId, message: publicMessage(error) });
  }
}
