import { HomeIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import { useIntl } from 'react-intl';
import StatusPage, {
  StatusPageLink,
} from '../modules/common/components/StatusPage';

const NotFound = () => {
  const { formatMessage } = useIntl();

  return (
    <StatusPage
      tone="warning"
      icon={QuestionMarkCircleIcon}
      title={formatMessage({
        id: 'page_not_found',
        defaultMessage: 'Page Not Found',
      })}
      status={formatMessage({ id: 'error_404', defaultMessage: '404 Error' })}
      message={formatMessage({
        id: 'not_found_message',
        defaultMessage: "Sorry, we couldn't find the page you're looking for.",
      })}
    >
      <StatusPageLink href="/" icon={HomeIcon}>
        {formatMessage({ id: 'back_to_home', defaultMessage: 'Back to Home' })}
      </StatusPageLink>
    </StatusPage>
  );
};

export default NotFound;

NotFound.getLayout = (page) => page;
