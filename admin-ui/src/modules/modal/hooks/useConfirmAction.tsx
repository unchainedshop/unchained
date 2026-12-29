import { useCallback, type ReactNode } from 'react';
import useRunAction, {
  type RunActionOptions,
} from '../../common/hooks/useRunAction';
import AlertMessage from '../components/AlertMessage';
import DangerMessage from '../components/DangerMessage';
import useModal from './useModal';

export interface ConfirmActionOptions extends Omit<RunActionOptions, 'action'> {
  /** Use `danger` (default) for destructive actions, it also offers to cancel. */
  variant?: 'danger' | 'info';
  headerText?: ReactNode;
  message?: ReactNode;
  okText?: string;
  icon?: ReactNode;
  onConfirm: () => Promise<unknown>;
}

/**
 * Asks for confirmation before an action. The dialog closes as soon as the user
 * confirms, the outcome is reported as a toast.
 */
const useConfirmAction = () => {
  const { setModal } = useModal();
  const runAction = useRunAction();

  return useCallback(
    async ({
      variant = 'danger',
      headerText,
      message,
      okText,
      icon,
      onConfirm,
      ...outcome
    }: ConfirmActionOptions) => {
      const onOkClick = async () => {
        setModal('');
        await runAction({ action: onConfirm, ...outcome });
      };

      await setModal(
        variant === 'danger' ? (
          <DangerMessage
            headerText={headerText}
            message={message}
            okText={okText}
            icon={icon}
            onCancelClick={() => setModal('')}
            onOkClick={onOkClick}
          />
        ) : (
          <AlertMessage
            headerText={headerText}
            message={message}
            buttonText={okText}
            icon={icon}
            onOkClick={onOkClick}
          />
        ),
      );
    },
    [runAction, setModal],
  );
};

export default useConfirmAction;
