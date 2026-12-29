import { useIntl } from 'react-intl';
import { DocumentTextIcon } from '@heroicons/react/24/outline';

const DocumentationLink = () => {
  const { formatMessage } = useIntl();
  const label = formatMessage({
    id: 'documentation',
    defaultMessage: 'Documentation',
  });

  return (
    <a
      href="https://docs.unchained.shop/admin-ui/overview"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="rounded-md p-2 text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
    >
      <DocumentTextIcon className="h-6 w-6" aria-hidden="true" />
    </a>
  );
};

export default DocumentationLink;
