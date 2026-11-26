import { parseISO } from 'date-fns';
import { useIntl } from 'react-intl';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../components/ui/card';
import { TrendingUp } from 'lucide-react';

const MetricGraphCard = ({
  icon,
  title,
  value,
  chart,
  dateRange = null,
}: {
  icon: React.ReactNode;
  title: string;
  value: string | number;
  chart: React.ReactNode;
  dateRange?: { start: string; end: string };
}) => {
  const { locale } = useIntl();
  const formatDay = (date: string) =>
    parseISO(date).toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
    });

  return (
    <Card>
      <CardHeader className="pb-2 flex justify-between gap-3">
        <div>
          <CardDescription className="flex items-center gap-2">
            {icon} {title}
          </CardDescription>
          <CardTitle className="text-3xl">{value}</CardTitle>
        </div>
        <div className="inline-flex items-center gap-2 text-sm text-text-secondary">
          <TrendingUp className="h-4 w-4" />
          {dateRange && (
            <span>
              {formatDay(dateRange.start)} {'-'} {formatDay(dateRange.end)}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>{chart}</CardContent>
    </Card>
  );
};

export default MetricGraphCard;
