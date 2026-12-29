import { ArrowPathIcon, SignalSlashIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import StatusPage from '../modules/common/components/StatusPage';

const Offline = () => {
  const { formatMessage } = useIntl();
  const router = useRouter();

  return (
    <StatusPage
      tone="offline"
      icon={SignalSlashIcon}
      title={formatMessage({
        id: 'offline_mode',
        defaultMessage: "You're Offline",
      })}
      status={formatMessage({
        id: 'connection_status',
        defaultMessage: 'No Connection',
      })}
      message={formatMessage({
        id: 'no_internet_access',
        defaultMessage:
          "You aren't connected to a working internet connection.",
      })}
      help={formatMessage({
        id: 'offline_help_message',
        defaultMessage: 'Please check your connection and try again.',
      })}
    >
      <Button
        onClick={() => router.reload()}
        icon={<ArrowPathIcon className="h-5 w-5" />}
        fullWidth
        text={formatMessage({
          id: 'retry',
          defaultMessage: 'Retry Connection',
        })}
      />
    </StatusPage>
  );
};

export default Offline;

Offline.getLayout = (page) => page;
