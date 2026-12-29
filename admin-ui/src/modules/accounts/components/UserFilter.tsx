import React from 'react';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import useFormatDateTime from '../../common/utils/useFormatDateTime';
import DateInputField from '@/components/ui/DateInput';

const UserFilter: React.FC = () => {
  const { parseDate } = useFormatDateTime();
  const router = useRouter();
  const { formatMessage } = useIntl();

  const updateQuery = (field: string, value: any) => {
    if (value)
      router.push({
        query: {
          ...router.query,
          [field]: value,
        },
      });
    else if (!value && router.query?.[field]) {
      const newQuery = router.query;
      delete newQuery[field];
      router.push({
        query: {
          ...newQuery,
        },
      });
    }
  };

  return (
    <>
      <div className="mt-5 flex flex-wrap gap-10">
        <div className="flex-1 min-w-[200px]">
          <label
            htmlFor="email-verified-filter"
            className="block text-sm font-medium text-text-secondary mb-1"
          >
            {formatMessage({
              id: 'email_verified_label',
              defaultMessage: 'E-Mail verified',
            })}
          </label>
          <select
            id="email-verified-filter"
            className="w-full p-2 border-1 border-border-default rounded-lg bg-surface-input text-text-primary focus:ring-2 focus:ring-focus-ring focus:outline-hidden"
            defaultValue={router.query?.emailVerified || ''}
            onChange={(e) => updateQuery('emailVerified', e.target.value)}
          >
            <option value="">
              {formatMessage({
                id: 'email_verified_default',
                defaultMessage: 'All',
              })}
            </option>
            <option value={true.toString()}>
              {formatMessage({
                id: 'email_verified_true',
                defaultMessage: 'verified',
              })}
            </option>
            <option value={false.toString()}>
              {formatMessage({
                id: 'email_verified_false',
                defaultMessage: 'unverified',
              })}
            </option>
          </select>
        </div>

        <div className="flex-1">
          <span className="block text-sm font-medium text-text-secondary mb-1">
            {formatMessage({
              id: 'login_date_range',
              defaultMessage: 'Login Date Range',
            })}
          </span>
          <div className="flex items-center flex-wrap md:flex-nowrap space-y-1 md:space-x-3">
            <label htmlFor="lastLoginStart" className="text-sm">
              {formatMessage({ id: 'from', defaultMessage: 'From' })}
            </label>
            <DateInputField
              id="lastLoginStart"
              onChange={(date: any) =>
                updateQuery('start', date ? new Date(date).toISOString() : null)
              }
              placeholder={formatMessage({
                id: 'start_date',
                defaultMessage: 'Start date',
              })}
              value={
                router.query.start
                  ? parseDate(router.query.start as string)
                  : null
              }
              containerClassName="w-full  focus:outline-hidden focus:ring-focus-ring"
            />
            <label htmlFor="lastLoginEnd" className="text-sm">
              {formatMessage({ id: 'to', defaultMessage: 'To' })}
            </label>
            <DateInputField
              id="lastLoginEnd"
              onChange={(date: any) =>
                updateQuery('end', date ? new Date(date).toISOString() : null)
              }
              placeholder={formatMessage({
                id: 'end_date',
                defaultMessage: 'End Date',
              })}
              value={
                router.query.end ? parseDate(router.query.end as string) : null
              }
              containerClassName="w-full  focus:outline-hidden focus:ring-focus-ring"
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default UserFilter;
