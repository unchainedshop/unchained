import type { Order } from '@unchainedshop/core-orders';
import {
  type UnchainedCore,
  DeliveryDirector,
  OrderPricingSheet,
  OrderPricingRowCategory,
  PaymentDirector,
} from '@unchainedshop/core';
import { ch } from '@unchainedshop/utils';
import { orderPriceFormatter, type PriceFormatter } from './orderPriceFormatter.ts';

export const getOrderSummaryData = async (
  order: Order,
  params: { locale: Intl.Locale; useNetPrice?: boolean; format?: PriceFormatter; decimals?: number },
  context: UnchainedCore,
) => {
  const { modules } = context;
  const { useNetPrice } = params || {};
  const formatPrice = await orderPriceFormatter(order, params, context);
  const orderDelivery =
    order.deliveryId &&
    (await modules.orders.deliveries.findDelivery({
      orderDeliveryId: order.deliveryId,
    }));

  if (!orderDelivery) throw new Error('Order delivery not found');

  const orderPayment =
    order.paymentId &&
    (await modules.orders.payments.findOrderPayment({
      orderPaymentId: order.paymentId,
    }));

  if (!orderPayment) throw new Error('Order payment not found');

  const paymentProvider = await modules.payment.paymentProviders.findProvider({
    paymentProviderId: orderPayment.paymentProviderId,
  });
  const deliveryProvider = await modules.delivery.findProvider({
    deliveryProviderId: orderDelivery.deliveryProviderId,
  });

  // Shipping deliveries store their address as context.address (updateCartDeliveryShipping)
  const deliveryAddress = ch.addressToString(
    orderDelivery?.context?.address || orderDelivery?.context?.deliveryAddress || order.billingAddress,
  );
  const billingAddress = ch.addressToString(order.billingAddress);
  const orderPricing = OrderPricingSheet({
    calculation: order.calculation,
    currencyCode: order.currencyCode,
  });

  const paymentTotal = orderPricing.total({
    category: OrderPricingRowCategory.Payment,
    useNetPrice,
  });

  const deliveryTotal = orderPricing.total({
    category: OrderPricingRowCategory.Delivery,
    useNetPrice,
  });

  const taxesTotal = orderPricing.total({
    category: OrderPricingRowCategory.Taxes,
    useNetPrice,
  });

  const itemsTotal = orderPricing.total({
    category: OrderPricingRowCategory.Items,
    useNetPrice,
  });

  const discountsTotal = orderPricing.total({
    category: OrderPricingRowCategory.Discounts,
    useNetPrice,
  });

  const total = orderPricing.total({ useNetPrice });

  const payment = paymentProvider
    ? (PaymentDirector.getAdapter(paymentProvider.adapterKey)?.label ?? paymentProvider.adapterKey)
    : undefined;
  const delivery = deliveryProvider
    ? (DeliveryDirector.getAdapter(deliveryProvider.adapterKey)?.label ?? deliveryProvider.adapterKey)
    : undefined;

  return {
    rawPrices: {
      items: itemsTotal,
      discounts: discountsTotal,
      taxes: taxesTotal,
      delivery: deliveryTotal,
      payment: paymentTotal,
      gross: total,
    },
    prices: {
      items: formatPrice(itemsTotal),
      discounts: formatPrice(discountsTotal),
      taxes: formatPrice(taxesTotal),
      delivery: formatPrice(deliveryTotal),
      payment: formatPrice(paymentTotal),
      gross: formatPrice(total),
    },
    payment,
    delivery,
    deliveryAddress,
    billingAddress,
  };
};
