'use client';

import React from 'react';
import { useRouter } from 'next/router';
import { normalizeQuery } from '../../modules/common/utils/utils';
import DateInputField from './DateInput';
import { useIntl } from 'react-intl';
import useFormatDateTime from '../../modules/common/utils/useFormatDateTime';

const DateRangeFilterInput = () => {
  const { parseDate } = useFormatDateTime();
  const { formatMessage } = useIntl();
  const router = useRouter();

  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[auto_1fr_auto_1fr]">
      <label htmlFor="work-start">
        {formatMessage({ id: 'from', defaultMessage: 'From' })}
      </label>
      <DateInputField
        id="work-start"
        onChange={(value: any) => {
          if (value)
            router.push({
              query: normalizeQuery(
                router.query,
                new Date(value).toISOString(),
                'start',
              ),
            });
          else {
            const { start, ...rest } = router.query;
            router.push({ query: { ...rest } });
          }
        }}
        placeholder={formatMessage({
          id: 'start_date',
          defaultMessage: 'Start date',
        })}
        value={router?.query?.start ? parseDate(router?.query?.start) : null}
        containerClassName="w-full"
      />
      <label htmlFor="work-end">
        {formatMessage({ id: 'to', defaultMessage: 'To' })}
      </label>
      <DateInputField
        id="work-end"
        onChange={(value: any) => {
          if (value)
            router.push({
              query: normalizeQuery(
                router.query,
                new Date(value).toISOString(),
                'end',
              ),
            });
          else {
            const { end, ...rest } = router.query;
            router.push({ query: { ...rest } });
          }
        }}
        placeholder={formatMessage({
          id: 'end_date',
          defaultMessage: 'End Date',
        })}
        value={
          router?.query?.end
            ? parseDate(router?.query?.end)
            : parseDate(new Date())
        }
        containerClassName="w-full"
      />
    </div>
  );
};

export default DateRangeFilterInput;
