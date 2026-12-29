import { useApolloClient } from '@apollo/client/react';
import {
  ArrowRightEndOnRectangleIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import Button from '@/components/ui/Button';
import logOut from '../modules/accounts/hooks/logOut';
import StatusPage from '../modules/common/components/StatusPage';

const Locked = () => {
  const { formatMessage } = useIntl();
  const apollo = useApolloClient();
  const router = useRouter();

  const handleLogout = async () => {
    await logOut(apollo, router);
    toast.success(
      formatMessage({
        id: 'goodbye_simple',
        defaultMessage: 'Goodbye!',
      }),
    );
  };

  return (
    <StatusPage
      tone="warning"
      icon={LockClosedIcon}
      title={formatMessage({
        id: 'access_restricted',
        defaultMessage: 'Access Restricted',
      })}
      status={formatMessage({ id: 'error_423', defaultMessage: '423 Locked' })}
      message={formatMessage({
        id: 'required-role-not-satisfied',
        defaultMessage:
          'Current account does not have access, please log in with an account that has the required role.',
      })}
      help={formatMessage({
        id: 'contact_admin_help',
        defaultMessage: 'Contact system administrator for further information.',
      })}
    >
      <Button
        onClick={handleLogout}
        icon={<ArrowRightEndOnRectangleIcon className="h-5 w-5" />}
        fullWidth
        text={formatMessage({
          id: 'use-another-account',
          defaultMessage: 'Use Another Account',
        })}
      />
    </StatusPage>
  );
};

export default Locked;

Locked.getLayout = (page) => page;
