import { Fragment } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '../../../components/ui/chart';
import MetricGraphCard from './MetricGraphCard';
import { CalculatorIcon, ShoppingCartIcon } from '@heroicons/react/24/outline';
import { useIntl } from 'react-intl';
import { useFormatPrice } from '../utils/utils';
import { CurrencyIcon } from 'lucide-react';

export interface SalesSummary {
  orderCount: number;
  summary: { date: string; orders: number }[];
  currencies: {
    currencyCode: string;
    totalSalesAmount: number;
    orderCount: number;
    averageOrderValue: number;
    summary: {
      date: string;
      sales: number;
      orders: number;
      avgOrderValue: number;
    }[];
  }[];
  dateRange?: { start: string; end: string };
}

const chartConfig = {
  sales: {
    label: 'Sales',
    color: 'hsl(var(--chart-1))',
  },
  orders: {
    label: 'Orders',
    color: 'hsl(var(--chart-2))',
  },
  avgOrderValue: {
    label: 'Avg Order Value',
    color: 'hsl(var(--chart-3))',
  },
} satisfies ChartConfig;

const noSales = [
  {
    currencyCode: null,
    totalSalesAmount: 0,
    orderCount: 0,
    averageOrderValue: 0,
    summary: [],
  },
];

const SalesSummaryReport = ({
  orderCount,
  summary = [],
  currencies = [],
  dateRange,
}: SalesSummary) => {
  const { formatMessage } = useIntl();
  const { formatPrice } = useFormatPrice();

  const priceChart = (
    data: SalesSummary['currencies'][number]['summary'],
    dataKey: 'sales' | 'avgOrderValue',
    currencyCode: string,
  ) => (
    <ChartContainer config={chartConfig}>
      <LineChart
        accessibilityLayer
        data={data}
        margin={{
          left: 12,
          right: 12,
        }}
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(value) => value.slice(0, 6)}
        />
        <YAxis hide />
        <ChartTooltip
          wrapperStyle={{ pointerEvents: 'auto', zIndex: 50 }}
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value) =>
                formatPrice({ currencyCode, amount: Number(value) })
              }
            />
          }
        />
        <Line
          dataKey={dataKey}
          type="natural"
          stroke={`var(--color-${dataKey})`}
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8">
      {(currencies.length ? currencies : noSales).map(
        ({
          currencyCode,
          totalSalesAmount,
          averageOrderValue,
          summary: sales,
        }) => (
          <Fragment key={String(currencyCode)}>
            <MetricGraphCard
              icon={<CurrencyIcon className="h-4 w-4" />}
              title={formatMessage({
                id: 'total_sales',
                defaultMessage: 'Total sales',
              })}
              value={formatPrice({ currencyCode, amount: totalSalesAmount })}
              chart={priceChart(sales, 'sales', currencyCode)}
              dateRange={dateRange}
            />
            <MetricGraphCard
              icon={<CalculatorIcon className="h-4 w-4" />}
              title={formatMessage({
                id: 'average_order_value',
                defaultMessage: 'Average order value',
              })}
              value={formatPrice({ currencyCode, amount: averageOrderValue })}
              chart={priceChart(sales, 'avgOrderValue', currencyCode)}
              dateRange={dateRange}
            />
          </Fragment>
        ),
      )}

      <MetricGraphCard
        icon={<ShoppingCartIcon className="h-4 w-4" />}
        title={formatMessage({
          id: 'total_orders',
          defaultMessage: 'Total orders',
        })}
        value={orderCount}
        chart={
          <ChartContainer config={chartConfig}>
            <BarChart
              accessibilityLayer
              data={summary}
              margin={{
                left: 12,
                right: 12,
              }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis hide />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <Bar dataKey="orders" fill="var(--color-orders)" radius={4} />
            </BarChart>
          </ChartContainer>
        }
        dateRange={dateRange}
      />
    </div>
  );
};

export default SalesSummaryReport;
