import React from 'react';
import { useIntl } from 'react-intl';
import type { ImportResult } from '../../common/hooks/useCSVImport';
import ModalTitle from './ModalTitle';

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
      <ModalTitle className="text-lg font-semibold mb-4 text-text-primary">
        {title ||
          formatMessage({
            id: 'import_results',
            defaultMessage: 'Import Results',
          })}
      </ModalTitle>

      {result?.success > 0 && (
        <p className="text-emerald-600 dark:text-emerald-400">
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
          <p className="text-danger mt-2">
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
              <p key={i} className="text-sm text-danger">
                {err}
              </p>
            ))}
            {result.errors.length > 10 && (
              <p className="text-sm text-text-muted">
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
