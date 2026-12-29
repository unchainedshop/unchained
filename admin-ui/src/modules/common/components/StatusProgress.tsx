import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { CheckIcon } from '@heroicons/react/24/outline';
import useFormatDateTime from '../utils/useFormatDateTime';
import { OrderStatusBadge } from '../../order/components/OrderStatusBadge';

interface TimelineStep {
  /** Position of the status, all steps up to the current one are reached. */
  id: number;
  /** Field of `data` with the date on which the status was reached. */
  content: string;
  visible: boolean;
  /** Action that is offered instead of the name of the status. */
  Component?: ReactNode;
}

interface StatusProgressProps {
  data: any;
  statusTypes: { value: string; label?: string }[];
  timeline: Record<string, TimelineStep>;
}

const BAR_COLORS = {
  CONFIRMED: 'bg-lime-600',
  PENDING: 'bg-amber-600',
  OPEN: 'bg-sky-600',
};

const StatusProgress = ({
  data,
  statusTypes,
  timeline,
}: StatusProgressProps) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();

  const currentStep = timeline[data?.status];
  const currentDate = data[currentStep?.content];
  const statuses = statusTypes.filter(({ value }) => timeline[value]?.visible);

  const isReached = (status: string) => currentStep?.id >= timeline[status].id;

  const formatStepDate = (status: string) => {
    const date = data[timeline[status].content];
    return isReached(status) && date
      ? formatDateTime(date, { dateStyle: 'short', timeStyle: 'short' })
      : null;
  };

  const statusLabels = {
    CONFIRMED: formatMessage({
      id: 'confirmed',
      defaultMessage: 'Confirmed',
    }),
    PENDING: formatMessage({ id: 'pending', defaultMessage: 'Pending' }),
    OPEN: formatMessage({ id: 'open', defaultMessage: 'Open' }),
    FULFILLED: formatMessage({
      id: 'fulfilled',
      defaultMessage: 'Fulfilled',
    }),
    REJECTED: formatMessage({ id: 'rejected', defaultMessage: 'Rejected' }),
  };

  return (
    <>
      <ul className="my-4 sm:hidden">
        {statuses.map(({ value }, index) => {
          const nextStatus = statuses[index + 1]?.value;
          return (
            <li key={value} className="relative pb-8">
              {nextStatus && (
                <span
                  className={clsx(
                    'absolute top-2.5 left-2.5 -ml-px h-full w-0.5',
                    isReached(nextStatus) ? 'bg-accent' : 'bg-surface-raised',
                  )}
                  aria-hidden="true"
                />
              )}
              <div className="relative flex items-center gap-4">
                <span
                  className={clsx(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                    isReached(value)
                      ? 'bg-accent'
                      : 'border border-border-default bg-surface',
                  )}
                >
                  {isReached(value) && (
                    <CheckIcon
                      className="h-4 w-4 text-text-on-accent"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 text-sm text-text-primary">
                  <span className="uppercase">
                    {statusLabels[value] || value}
                  </span>
                  {timeline[value].Component}
                  <span className="whitespace-nowrap text-text-muted">
                    {formatStepDate(value)}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="bg-surface p-4 shadow-sm dark:border dark:border-border-subtle dark:shadow-none sm:rounded-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
          <OrderStatusBadge status={data.status} />
          <span>
            {currentDate
              ? formatDateTime(currentDate, {
                  dateStyle: 'full',
                  timeStyle: 'medium',
                })
              : formatMessage({ id: 'in_cart', defaultMessage: 'In cart' })}
          </span>
        </div>
        <ul className="mt-4 hidden text-sm font-medium sm:flex">
          {statuses.map(({ value }) => (
            <li key={value} className="flex-auto">
              <div
                className={clsx(
                  'mr-1 mb-2 h-2',
                  isReached(value)
                    ? BAR_COLORS[data.status] || 'bg-emerald-600'
                    : 'bg-surface-raised',
                )}
                aria-hidden="true"
              />
              {timeline[value].Component ? (
                <div className="flex flex-wrap gap-2">
                  {timeline[value].Component}
                </div>
              ) : (
                <span
                  className={clsx(
                    'uppercase',
                    isReached(value) ? 'text-text-primary' : 'text-text-muted',
                  )}
                >
                  {statusLabels[value] || value}
                </span>
              )}
              <span className="block text-text-primary">
                {formatStepDate(value)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};

export default StatusProgress;
