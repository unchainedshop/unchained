import { useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import { Button, SearchField } from '@unchainedshop/admin-ui/ui';
import useAttendeeExport from '../hooks/useAttendeeExport.ts';
import useTicketAttendees from '../hooks/useTicketAttendees.ts';
import { EmptyNotice } from './Notice.tsx';

export default function AttendeeRoster({
  productIds,
  name,
  count,
  revision,
  withAvatar = false,
  children,
}: {
  productIds: string[];
  name: string;
  count: number;
  revision?: string;
  withAvatar?: boolean;
  children: (tickets: any[]) => ReactNode;
}) {
  const { formatMessage } = useIntl();
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [exporting, setExporting] = useState(false);
  const { tickets, hasMore, limit, loading, error, fetchAll } = useTicketAttendees(
    productIds,
    filter,
    offset,
    withAvatar,
    revision,
  );
  const exportAttendees = useAttendeeExport();
  const onExport = async () => {
    setExporting(true);
    try {
      exportAttendees(await fetchAll(), name);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <SearchField
            defaultValue={filter}
            onInputChange={(value) => {
              setOffset(0);
              setFilter(value);
            }}
          />
        </div>
        <Button
          variant="secondary"
          disabled={!count || exporting}
          onClick={onExport}
          text={formatMessage({ id: 'export_attendees_csv', defaultMessage: 'Export CSV' })}
        />
      </div>
      {tickets?.length ? (
        children(tickets)
      ) : (
        <EmptyNotice>
          {loading
            ? formatMessage({ id: 'loading', defaultMessage: 'Loading…' })
            : error
              ? error.message
              : filter
                ? formatMessage({
                    id: 'attendee_no_matches',
                    defaultMessage: 'No ticket matches the filter.',
                  })
                : formatMessage({
                    id: 'no_tickets_issued',
                    defaultMessage: 'No tickets have been issued yet.',
                  })}
        </EmptyNotice>
      )}
      {(offset > 0 || hasMore) && (
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={!offset || loading}
            onClick={() => setOffset(Math.max(0, offset - limit))}
            text={formatMessage({ id: 'previous', defaultMessage: 'Previous' })}
          />
          <Button
            variant="secondary"
            disabled={!hasMore || loading}
            onClick={() => setOffset(offset + limit)}
            text={formatMessage({ id: 'next', defaultMessage: 'Next' })}
          />
        </div>
      )}
    </div>
  );
}
