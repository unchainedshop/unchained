import type { Context } from '../../../../context.ts';
import { resolveDateRange, resolveOrderFilters, summarizeSales } from '../../../utils/orderFilters.ts';
import type { Params } from '../schemas.ts';

const dayLabel = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default async function getSalesSummary(context: Context, params: Params<'SALES_SUMMARY'>) {
  const { modules } = context;
  const { from, to, days = 30, paymentProviderIds, deliveryProviderIds, status } = params;
  const { startDate, endDate } = resolveDateRange(from, to, days);
  const dateRange = { start: startDate.toISOString(), end: endDate.toISOString() };

  const filters = await resolveOrderFilters(modules, { paymentProviderIds, deliveryProviderIds });
  if (!filters) return { orderCount: 0, summary: [], currencies: [], dateRange };

  const orders = await modules.orders.findOrders({ dateRange, ...filters, status } as any);

  const labels = Array.from({ length: days }, (_, index) =>
    dayLabel(new Date(endDate.getTime() - (days - 1 - index) * 86400000)),
  );

  return {
    ...summarizeSales(orders, { startDate, endDate, labels, labelOf: dayLabel }),
    dateRange,
  };
}
