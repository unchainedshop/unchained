import {
  ArrowRightEndOnRectangleIcon,
  HomeIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';
import { useIntl } from 'react-intl';
import useCurrentUser from '../modules/accounts/hooks/useCurrentUser';
import StatusPage, {
  StatusPageLink,
} from '../modules/common/components/StatusPage';

const NotAuthorized = () => {
  const { formatMessage } = useIntl();
  const { currentUser } = useCurrentUser();

  return (
    <StatusPage
      tone="danger"
      icon={LockClosedIcon}
      title={formatMessage({
        id: 'unauthorized_page',
        defaultMessage: 'Access Forbidden',
      })}
      status={formatMessage({
        id: 'error_403',
        defaultMessage: '403 Unauthorized',
      })}
      message={formatMessage({
        id: 'not_access_message',
        defaultMessage:
          'Sorry, the page you are trying to access has restricted access.',
      })}
    >
      {currentUser?._id ? (
        <StatusPageLink href="/" icon={HomeIcon}>
          {formatMessage({
            id: 'back_to_home',
            defaultMessage: 'Back to Home',
          })}
        </StatusPageLink>
      ) : (
        <StatusPageLink href="/log-in" icon={ArrowRightEndOnRectangleIcon}>
          {formatMessage({ id: 'go_to_login', defaultMessage: 'Go to Login' })}
        </StatusPageLink>
      )}
    </StatusPage>
  );
};

export default NotAuthorized;

NotAuthorized.getLayout = (page) => page;
