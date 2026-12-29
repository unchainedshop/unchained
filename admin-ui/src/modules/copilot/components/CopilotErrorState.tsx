import React from 'react';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';

const CopilotErrorState = ({ onRetry }: { onRetry: () => void }) => {
  const { formatMessage } = useIntl();
  return (
    <div className="flex flex-col min-h-screen bg-surface-subtle font-sans">
      <div className="py-16 text-center max-w-lg mx-auto">
        <p className="mt-2 text-sm text-rose-400 dark:text-rose-300">
          {formatMessage({
            id: 'chat_error_retry_message',
            defaultMessage:
              'An error occurred while processing your request, please reload the  conversation and submit something shorter.',
          })}
        </p>
        <Button
          className="mt-6"
          variant="secondary"
          onClick={onRetry}
          text={formatMessage({ id: 'retry_prompt', defaultMessage: 'Retry' })}
        />
      </div>
    </div>
  );
};

export default React.memo(CopilotErrorState);
