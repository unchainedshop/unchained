import { useCallback } from 'react';
import { useIntl, type IntlShape } from 'react-intl';
import { toast } from 'react-toastify';
import getGraphQLError from '../utils/getGraphQLError';

export interface RunActionOptions {
  action: () => Promise<unknown>;
  successMessage?: string;
  /** Runs after the success message, e.g. to leave the page of a deleted entity. */
  onSuccess?: () => unknown;
  /** Translates errors with a known code. Defaults to the server's message. */
  getErrorMessage?: (
    error: unknown,
    formatMessage: IntlShape['formatMessage'],
  ) => string;
}

const getDefaultErrorMessage = (
  error: unknown,
  formatMessage: IntlShape['formatMessage'],
) =>
  getGraphQLError(error)?.message ||
  formatMessage({
    id: 'error-something-went-wrong',
    defaultMessage:
      'Unable to complete the task successfully. Please try again.',
  });

/** Runs a mutation outside of a form and reports its outcome as a toast. */
const useRunAction = () => {
  const { formatMessage } = useIntl();

  return useCallback(
    async ({
      action,
      successMessage,
      onSuccess,
      getErrorMessage = getDefaultErrorMessage,
    }: RunActionOptions): Promise<void> => {
      try {
        await action();
        if (successMessage) toast.success(successMessage);
        await onSuccess?.();
      } catch (error) {
        toast.error(getErrorMessage(error, formatMessage));
      }
    },
    [formatMessage],
  );
};

export default useRunAction;
