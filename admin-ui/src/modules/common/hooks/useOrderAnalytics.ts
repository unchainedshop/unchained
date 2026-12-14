import { useCallback, useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useIntl } from 'react-intl';
import { parseISO, subDays, startOfDay, endOfDay } from 'date-fns';
import {
  IOrderAnalyticsQuery,
  IOrderAnalyticsQueryVariables,
} from '../../../gql/types';
import type { SalesSummary } from '../components/SalesSummaryReport';

const ORDER_ANALYTICS_QUERY = gql`
  query OrderAnalytics($dateRange: DateFilterInput) {
    orderStatistics(dateRange: $dateRange) {
      confirmRecords {
        date
        total {
          amount
          currencyCode
        }
        count
      }
      confirmCount
    }
  }
`;

type Sales = Map<string, { sales: number; orders: number }>;

const addSales = (
  sales: Sales,
  date: string,
  amount: number,
  orders: number,
) => {
  const entry = sales.get(date) ?? { sales: 0, orders: 0 };
  entry.sales += amount;
  entry.orders += orders;
  sales.set(date, entry);
};

const useOrderAnalytics = ({
  days = 30,
  skip = false,
}: {
  days?: number;
  skip?: boolean;
}): SalesSummary & { loading: boolean } => {
  const { locale } = useIntl();
  const formatDay = useCallback(
    (date: Date) =>
      date.toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
    [locale],
  );
  const endDate = useMemo(() => new Date(), []);
  const startDate = subDays(endDate, days);

  const dateRange = useMemo(
    () => ({
      start: startOfDay(startDate).toISOString(),
      end: endOfDay(endDate).toISOString(),
    }),
    [startDate, endDate],
  );

  const { data, loading } = useQuery<
    IOrderAnalyticsQuery,
    IOrderAnalyticsQueryVariables
  >(ORDER_ANALYTICS_QUERY, {
    variables: { dateRange },
    errorPolicy: 'all',
    skip,
  });

  return useMemo(() => {
    const dates = [
      ...new Set(
        Array.from({ length: days }, (_, index) =>
          formatDay(subDays(endDate, days - 1 - index)),
        ),
      ),
    ];
    const orderCounts = new Map<string, number>();
    const salesByCurrency = new Map<string, Sales>();
    data?.orderStatistics?.confirmRecords.forEach(({ date, total, count }) => {
      if (!date || !count) return;
      const day = formatDay(parseISO(date));
      orderCounts.set(day, (orderCounts.get(day) ?? 0) + count);
      if (!salesByCurrency.has(total.currencyCode))
        salesByCurrency.set(total.currencyCode, new Map());
      addSales(
        salesByCurrency.get(total.currencyCode),
        day,
        total.amount,
        count,
      );
    });

    const currencies = [...salesByCurrency]
      .map(([currencyCode, sales]) => {
        const entries = [...sales.values()];
        const totalSalesAmount = entries.reduce((sum, e) => sum + e.sales, 0);
        const orderCount = entries.reduce((sum, e) => sum + e.orders, 0);
        return {
          currencyCode,
          totalSalesAmount,
          orderCount,
          averageOrderValue: totalSalesAmount / orderCount,
          summary: dates.map((date) => {
            const { sales: amount = 0, orders = 0 } = sales.get(date) ?? {};
            return {
              date,
              sales: amount,
              orders,
              avgOrderValue: orders > 0 ? Math.round(amount / orders) : 0,
            };
          }),
        };
      })
      .sort(
        (a, b) =>
          b.orderCount - a.orderCount ||
          a.currencyCode.localeCompare(b.currencyCode),
      );

    return {
      orderCount: data?.orderStatistics?.confirmCount ?? 0,
      summary: dates.map((date) => ({
        date,
        orders: orderCounts.get(date) ?? 0,
      })),
      currencies,
      dateRange,
      loading,
    };
  }, [data, loading, dateRange, days, endDate, formatDay]);
};

export default useOrderAnalytics;
