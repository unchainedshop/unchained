import React from 'react';
import { useIntl } from 'react-intl';
import Badge from '@/components/ui/Badge';
import { ORDER_STATUSES } from '../../common/data/miscellaneous';

type OrderStatus =
  'PENDING' | 'CONFIRMED' | 'OPEN' | 'FULFILLED' | 'REJECTED' | string;

type OrderStatusBadgeProps = {
  status: OrderStatus;
  className?: string;
};
export const OrderStatusBadge: React.FC<OrderStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const { formatMessage } = useIntl();

  const statusMessages: Record<string, string> = {
    PENDING: formatMessage({ id: 'pending', defaultMessage: 'Pending' }),
    CONFIRMED: formatMessage({ id: 'confirmed', defaultMessage: 'Confirmed' }),
    OPEN: formatMessage({ id: 'open', defaultMessage: 'Open' }),
    FULFILLED: formatMessage({ id: 'fulfilled', defaultMessage: 'Fulfilled' }),
    REJECTED: formatMessage({ id: 'rejected', defaultMessage: 'Rejected' }),
  };

  // enrollments and quotations have more statuses, only an order without one is a cart
  const message =
    statusMessages[status] ||
    status ||
    formatMessage({ id: 'cart', defaultMessage: 'Cart' });

  return (
    <Badge
      text={message}
      color={ORDER_STATUSES[status]}
      square
      className={`uppercase ${className}`}
    />
  );
};
