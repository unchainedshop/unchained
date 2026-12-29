import { useIntl } from 'react-intl';

const ListHeader = ({ children = null, totalRecords = null }) => {
  const { formatMessage } = useIntl();
  return (
    <div className="mt-5">
      {totalRecords !== null ? (
        <div className="text-md text-text-primary mb-3">
          {formatMessage(
            { id: 'total_records', defaultMessage: '{total} records found' },
            {
              total: totalRecords ?? 0,
            },
          )}
        </div>
      ) : null}
      {children && (
        <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs leading-6 text-text-muted">
          {children}
        </div>
      )}
    </div>
  );
};

export default ListHeader;
