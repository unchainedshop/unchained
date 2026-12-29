import { useIntl } from 'react-intl';

const StatusInformation = ({
  enumType,
  currentType,
  label,
  component = null,
}) => {
  const { formatMessage } = useIntl();

  const getTranslatedType = (type) => {
    switch (type) {
      case 'INVOICE':
        return formatMessage({ id: 'invoice', defaultMessage: 'INVOICE' });
      case 'SHIPPING':
        return formatMessage({
          id: 'shipping_method',
          defaultMessage: 'SHIPPING',
        });
      case 'OPEN':
        return formatMessage({ id: 'open', defaultMessage: 'Open' });
      case 'DELIVERED':
        return formatMessage({
          id: 'delivered',
          defaultMessage: 'Delivered',
        }).toUpperCase();
      case 'FAILED':
        return formatMessage({
          id: 'failed',
          defaultMessage: 'Failed',
        }).toUpperCase();
      case 'PAID':
        return formatMessage({
          id: 'paid',
          defaultMessage: 'Paid',
        }).toUpperCase();
      default:
        return type;
    }
  };

  return (
    component || (
      <span
        title={label}
        className={`${
          currentType === enumType
            ? 'bg-surface-raised'
            : 'bg-surface opacity-10'
        } mr-2 mb-2 inline-flex items-center rounded-md border border-border-default px-2 py-1 text-sm uppercase text-text-primary transition-colors duration-200 ease-in-out hover:bg-surface-raised focus:outline-hidden focus:ring-2 focus:ring-focus-ring focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-slate-800`}
      >
        {getTranslatedType(enumType)}
      </span>
    )
  );
};

export default StatusInformation;
