import React from 'react';
import { useIntl } from 'react-intl';
import Badge from '@/components/ui/Badge';
type ProductStatusBadgeProps = {
  status: 'DRAFT' | 'ACTIVE' | 'DELETED';
};
const PRODUCT_STATUS = {
  DRAFT: 'yellow',
  ACTIVE: 'emerald',
  DELETED: 'amber',
  null: 'yellow',
  undefined: 'yellow',
};
export const ProductStatusBadge: React.FC<ProductStatusBadgeProps> = ({
  status,
}) => {
  const { formatMessage } = useIntl();

  const statusMessages: Record<string, string> = {
    PENDING: formatMessage({ id: 'pending', defaultMessage: 'Pending' }),
    CONFIRMED: formatMessage({ id: 'confirmed', defaultMessage: 'Confirmed' }),
    OPEN: formatMessage({ id: 'open', defaultMessage: 'Open' }),
    FULFILLED: formatMessage({ id: 'fulfilled', defaultMessage: 'Fulfilled' }),
    REJECTED: formatMessage({ id: 'rejected', defaultMessage: 'Rejected' }),
  };

  const getProductStatusLabel = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return formatMessage({ id: 'active', defaultMessage: 'Active' });
      case 'DRAFT':
        return formatMessage({ id: 'draft', defaultMessage: 'Draft' });
      case 'DELETED':
        return formatMessage({
          id: 'deleted',
          defaultMessage: 'Deleted',
        });
      default:
        return formatMessage({ id: 'draft', defaultMessage: 'Draft' });
    }
  };

  return (
    <Badge
      text={getProductStatusLabel(status)}
      color={PRODUCT_STATUS[status] || 'yellow'}
      square
      dotted
    />
  );
};
