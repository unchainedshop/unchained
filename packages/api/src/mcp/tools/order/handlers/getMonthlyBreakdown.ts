import type { Context } from '../../../../context.ts';
import { resolveDateRange, resolveOrderFilters, summarizeSales } from '../../../utils/orderFilters.ts';
import type { Params } from '../schemas.ts';

const monthLabel = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export default async function getMonthlyBreakdown(
  context: Context,
  params: Params<'MONTHLY_BREAKDOWN'>,
) {
  const { modules } = context;
  const { from, to, paymentProviderIds, deliveryProviderIds, status } = params;
  const { startDate, endDate } = resolveDateRange(from, to);
  const dateRange = { start: startDate.toISOString(), end: endDate.toISOString() };

  const filters = await resolveOrderFilters(modules, { paymentProviderIds, deliveryProviderIds });
  if (!filters) return { orderCount: 0, summary: [], currencies: [], dateRange };

  const orders = await modules.orders.findOrders({ dateRange, status, ...filters } as any);

  const labels = Array.from({ length: 12 }, (_, index) =>
    monthLabel(new Date(endDate.getFullYear(), endDate.getMonth() - 11 + index, 1)),
  );

  return {
    ...summarizeSales(orders, { startDate, endDate, labels, labelOf: monthLabel }),
    dateRange,
  };
}
