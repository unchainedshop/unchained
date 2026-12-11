import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { OrderPricingSheet, type OrderPricingCalculation } from '@unchainedshop/core';
import type { Context } from '../../../../context.ts';
import getMonthlyBreakdown from './getMonthlyBreakdown.ts';
import getSalesSummary from './getSalesSummary.ts';

const params = { from: '2026-09-01T00:00:00Z', to: '2026-09-30T23:59:59Z', days: 30 };

const contextForOrders = (
  orders: { calculation?: OrderPricingCalculation[]; currencyCode?: string }[],
) =>
  ({
    modules: {
      orders: {
        findOrders: async () =>
          orders.map(({ calculation, currencyCode = 'CHF' }, index) => ({
            _id: `order-${index}`,
            created: new Date('2026-09-07T12:00:00Z'),
            currencyCode,
            calculation,
          })),
      },
    },
  }) as unknown as Context;

const contextForCalculations = (calculations: (OrderPricingCalculation[] | undefined)[]) =>
  contextForOrders(calculations.map((calculation) => ({ calculation })));

const salesOf = ({ summary }: { summary: { sales: number; orders: number; avgOrderValue: number }[] }) =>
  summary
    .filter(({ orders }) => orders)
    .map(({ sales, orders, avgOrderValue }) => ({ sales, orders, avgOrderValue }));

for (const [name, handler] of [
  ['sales summary', getSalesSummary],
  ['monthly breakdown', getMonthlyBreakdown],
] as const) {
  describe(name, () => {
    test('reports the same gross item revenue for fresh and migrated orders', async () => {
      const fresh = OrderPricingSheet({ currencyCode: 'CHF' });
      fresh.addItems({ amount: 9_285, taxAmount: 715 });
      fresh.addDelivery({ amount: 1_857, taxAmount: 143 });
      fresh.addPayment({ amount: 464, taxAmount: 36 });
      fresh.addDiscount({ amount: -928.5, taxAmount: -71.5, discountId: 'discount' });

      const migrated: OrderPricingCalculation[] = [
        { category: 'ITEMS', amount: 10_000 },
        { category: 'ITEMS', amount: -715, isNetPrice: true },
        { category: 'TAXES', baseCategory: 'ITEMS', amount: 715 },
        ...fresh.calculation.filter((row) => row.category !== 'ITEMS' && row.baseCategory !== 'ITEMS'),
      ];

      const freshResult = await handler(contextForCalculations([fresh.calculation]), params);
      const migratedResult = await handler(contextForCalculations([migrated]), params);
      assert.equal(freshResult.currencies[0].totalSalesAmount, 10_000);
      assert.deepEqual(freshResult, migratedResult);

      const combined = await handler(contextForCalculations([fresh.calculation, migrated]), params);
      assert.equal(combined.orderCount, 2);
      const [chf] = combined.currencies;
      assert.equal(chf.totalSalesAmount, 20_000);
      assert.equal(chf.orderCount, 2);
      assert.equal(chf.averageOrderValue, 10_000);
      assert.deepEqual(salesOf(chf), [{ sales: 20_000, orders: 2, avgOrderValue: 10_000 }]);
    });

    test('sums every item balance and tax without rounding individual orders', async () => {
      const pricing = OrderPricingSheet({ currencyCode: 'CHF' });
      pricing.addItems({ amount: 1.125, taxAmount: 0.125 });
      pricing.addItems({ amount: 0.5, taxAmount: 0.125 });
      pricing.addDelivery({ amount: 10, taxAmount: 1 });

      const result = await handler(
        contextForCalculations([pricing.calculation, pricing.calculation]),
        params,
      );

      const [chf] = result.currencies;
      assert.equal(chf.totalSalesAmount, 3.75);
      assert.equal(chf.averageOrderValue, 1.875);
      assert.deepEqual(salesOf(chf), [{ sales: 3.75, orders: 2, avgOrderValue: 2 }]);
    });

    test('counts orders with absent or empty calculations without adding revenue', async () => {
      const result = await handler(contextForCalculations([undefined, []]), params);

      assert.equal(result.orderCount, 2);
      assert.deepEqual(
        result.currencies.map(({ totalSalesAmount, orderCount, averageOrderValue }) => ({
          totalSalesAmount,
          orderCount,
          averageOrderValue,
        })),
        [{ totalSalesAmount: 0, orderCount: 2, averageOrderValue: 0 }],
      );
    });

    test('totals every currency on its own', async () => {
      const chf = OrderPricingSheet({ currencyCode: 'CHF' });
      chf.addItems({ amount: 9_285, taxAmount: 715 });
      const jpy = OrderPricingSheet({ currencyCode: 'JPY' });
      jpy.addItems({ amount: 1_500, taxAmount: 0 });

      const result = await handler(
        contextForOrders([
          { calculation: jpy.calculation, currencyCode: 'JPY' },
          { calculation: chf.calculation, currencyCode: 'CHF' },
          { calculation: chf.calculation, currencyCode: 'CHF' },
        ]),
        params,
      );

      assert.equal(result.orderCount, 3);
      assert.deepEqual(
        result.summary.filter(({ orders }) => orders).map(({ orders }) => orders),
        [3],
      );
      assert.deepEqual(
        result.currencies.map(({ currencyCode, totalSalesAmount, orderCount, averageOrderValue }) => ({
          currencyCode,
          totalSalesAmount,
          orderCount,
          averageOrderValue,
        })),
        [
          { currencyCode: 'CHF', totalSalesAmount: 20_000, orderCount: 2, averageOrderValue: 10_000 },
          { currencyCode: 'JPY', totalSalesAmount: 1_500, orderCount: 1, averageOrderValue: 1_500 },
        ],
      );
      assert.deepEqual(salesOf(result.currencies[1]), [
        { sales: 1_500, orders: 1, avgOrderValue: 1_500 },
      ]);
    });
  });
}
