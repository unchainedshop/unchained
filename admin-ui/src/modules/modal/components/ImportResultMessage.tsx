import React from 'react';
import { useIntl } from 'react-intl';
import type { ImportResult } from '../../common/hooks/useCSVImport';

interface ImportResultMessageProps {
  result: ImportResult;
  title?: string;
}

const ImportResultMessage: React.FC<ImportResultMessageProps> = ({
  result,
  title,
}) => {
  const { formatMessage } = useIntl();
  return (
    <div className="p-4">
      <h3 className="text-lg font-semibold mb-4">
        {title ||
          formatMessage({
            id: 'import_results',
            defaultMessage: 'Import Results',
          })}
      </h3>

      {result?.success > 0 && (
        <p className="text-green-600">
          {formatMessage(
            {
              id: 'items_queued_for_import',
              defaultMessage:
                '{count, plural, one {# entry} other {# entries}} queued for import, the work queue shows the outcome',
            },
            { count: result.success },
          )}
        </p>
      )}

      {result?.errors?.length > 0 && (
        <div>
          <p className="text-red-600 mt-2">
            {formatMessage(
              {
                id: 'import_problems',
                defaultMessage:
                  'Not imported, {count, plural, one {# problem} other {# problems}}:',
              },
              { count: result.errors.length },
            )}
          </p>
          <div className="mt-2 max-h-40 overflow-y-auto">
            {result.errors.slice(0, 10).map((err, i) => (
              <p key={i} className="text-sm text-red-500">
                {err}
              </p>
            ))}
            {result.errors.length > 10 && (
              <p className="text-sm text-gray-500">
                {formatMessage(
                  {
                    id: 'import_more_problems',
                    defaultMessage:
                      '{count, plural, one {and # more problem} other {and # more problems}}',
                  },
                  { count: result.errors.length - 10 },
                )}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ImportResultMessage;
