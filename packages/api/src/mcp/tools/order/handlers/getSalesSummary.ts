import type { Context } from '../../../../context.ts';
import { resolveDateRange, summarizeSales } from '../../../utils/salesAnalytics.ts';
import type { Params } from '../schemas.ts';

const dayLabel = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default async function getSalesSummary(context: Context, params: Params<'SALES_SUMMARY'>) {
  const { modules } = context;
  const { from, to, days = 30, ...filters } = params;
  const { startDate, endDate } = resolveDateRange(from, to, days);
  const dateRange = { start: startDate.toISOString(), end: endDate.toISOString() };

  const orders = await modules.orders.findOrders({ dateRange, ...filters } as any);

  const labels = Array.from({ length: days }, (_, index) =>
    dayLabel(new Date(endDate.getTime() - (days - 1 - index) * 86400000)),
  );

  return {
    ...summarizeSales(orders, { startDate, endDate, labels, labelOf: dayLabel }),
    dateRange,
  };
}
