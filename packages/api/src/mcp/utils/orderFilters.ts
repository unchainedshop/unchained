import { OrderPricingRowCategory, OrderPricingSheet } from '@unchainedshop/core';
import type { Order } from '@unchainedshop/core-orders';
import type { Context } from '../../context.ts';

export const resolveOrderFilters = async (
  modules: Context['modules'],
  {
    paymentProviderIds,
    deliveryProviderIds,
  }: {
    paymentProviderIds?: string[];
    deliveryProviderIds?: string[];
  },
) => {
  const [orderPayments, orderDeliveries] = await Promise.all([
    paymentProviderIds?.length
      ? modules.orders.payments.findOrderPaymentsByProviderIds({ paymentProviderIds })
      : [],
    deliveryProviderIds?.length
      ? modules.orders.deliveries.findDeliveryByProvidersId({ deliveryProviderIds })
      : [],
  ]);

  if (
    (paymentProviderIds?.length && !orderPayments.length) ||
    (deliveryProviderIds?.length && !orderDeliveries.length)
  ) {
    return null;
  }

  return {
    paymentIds: orderPayments.map((p) => p._id),
    deliveryIds: orderDeliveries.map((d) => d._id),
  };
};

type Sales = Map<string, { sales: number; orders: number }>;

const addSale = (sales: Sales, label: string, amount: number) => {
  const entry = sales.get(label) ?? { sales: 0, orders: 0 };
  entry.sales += amount;
  entry.orders += 1;
  sales.set(label, entry);
};

export const summarizeSales = (
  orders: Pick<Order, 'created' | 'currencyCode' | 'calculation'>[],
  {
    startDate,
    endDate,
    labels,
    labelOf,
  }: { startDate: Date; endDate: Date; labels: string[]; labelOf: (date: Date) => string },
) => {
  const dates = [...new Set(labels)];
  const orderCounts = new Map<string, number>();
  const salesByCurrency = new Map<string, Sales>();

  for (const order of orders) {
    const orderDate = new Date(order.created);
    if (orderDate < startDate || orderDate > endDate) continue;

    const pricing = OrderPricingSheet({
      calculation: order.calculation,
      currencyCode: order.currencyCode,
    });
    // Preserve fractional gross amounts, as in customer-spending statistics.
    const itemsAmount =
      pricing.sum({ category: OrderPricingRowCategory.Items }) +
      pricing.taxSum({ baseCategory: OrderPricingRowCategory.Items });
    const label = labelOf(orderDate);
    orderCounts.set(label, (orderCounts.get(label) ?? 0) + 1);
    if (!salesByCurrency.has(order.currencyCode)) salesByCurrency.set(order.currencyCode, new Map());
    addSale(salesByCurrency.get(order.currencyCode)!, label, itemsAmount);
  }

  const total = (sales: Sales) =>
    [...sales.values()].reduce(
      (sum, entry) => ({ sales: sum.sales + entry.sales, orders: sum.orders + entry.orders }),
      { sales: 0, orders: 0 },
    );

  return {
    orderCount: [...orderCounts.values()].reduce((sum, count) => sum + count, 0),
    summary: dates.map((date) => ({ date, orders: orderCounts.get(date) ?? 0 })),
    currencies: [...salesByCurrency]
      .map(([currencyCode, sales]) => {
        const { sales: totalSalesAmount, orders: orderCount } = total(sales);
        return {
          currencyCode,
          totalSalesAmount,
          orderCount,
          averageOrderValue: totalSalesAmount / orderCount,
          summary: dates.map((date) => {
            const { sales: amount = 0, orders = 0 } = sales.get(date) ?? {};
            return {
              date,
              sales: Number(amount.toFixed(2)),
              orders,
              avgOrderValue: orders > 0 ? Math.round(amount / orders) : 0,
            };
          }),
        };
      })
      .sort((a, b) => b.orderCount - a.orderCount || a.currencyCode.localeCompare(b.currencyCode)),
  };
};

export const resolveDateRange = (from?: string, to?: string, fallbackDays = 30) => {
  const endDate = to ? new Date(to) : new Date();
  const startDate = from ? new Date(from) : new Date(endDate.getTime() - (fallbackDays - 1) * 86400000);
  return { startDate, endDate };
};
