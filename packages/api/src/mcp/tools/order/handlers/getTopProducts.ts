import type { Context } from '../../../../context.ts';
import { OrderStatus } from '@unchainedshop/core-orders';
import { resolveDateRange } from '../../../utils/salesAnalytics.ts';
import { getNormalizedProductDetails } from '../../../utils/getNormalizedProductDetails.ts';
import type { Params } from '../schemas.ts';

export default async function getTopProducts(context: Context, params: Params<'TOP_PRODUCTS'>) {
  const { modules } = context;
  const { from, to, limit = 10 } = params;

  const { startDate, endDate } = resolveDateRange(from, to);

  const orders = await modules.orders.findOrders(
    {
      status: [OrderStatus.CONFIRMED, OrderStatus.FULFILLED],
      dateRange: { start: startDate.toISOString(), end: endDate.toISOString() },
    },
    {
      projection: {
        _id: 1,
        currencyCode: 1,
      },
    },
  );

  const ordersByCurrency = Map.groupBy(orders, ({ currencyCode }) => currencyCode);
  const topProducts = (
    await Promise.all(
      [...ordersByCurrency].map(async ([currencyCode, currencyOrders]) => {
        const records = await modules.orders.positions.getTopProducts(
          currencyOrders.map(({ _id }) => _id),
          { limit },
        );
        return records.map((record) => ({ ...record, currencyCode }));
      }),
    )
  )
    .flat()
    .sort((a, b) => b.totalSold - a.totalSold)
    .slice(0, limit);

  const normalizedTopSellingProducts = await Promise.all(
    topProducts.map(async (p) => {
      const product = await getNormalizedProductDetails(p.productId, context);
      return {
        productId: p.productId?.toString?.() ?? null,
        product,
        currencyCode: p.currencyCode,
        totalSold: p.totalSold,
        totalRevenue: p.totalRevenue,
      };
    }),
  );

  return {
    products: normalizedTopSellingProducts,
    dateRange: {
      start: from ? new Date(from).toISOString() : null,
      end: to ? new Date(to).toISOString() : null,
    },
  };
}
