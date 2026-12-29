import { useRouter } from 'next/router';
import { IRoleAction } from '../../gql/types';

import { useIntl } from 'react-intl';

import BreadCrumbs from '@/components/ui/BreadCrumbs';
import Loading from '@/components/ui/Loading';
import PageHeader from '@/components/ui/PageHeader';
import useOrder from '../../modules/order/hooks/useOrder';
import OrderDetail from '../../modules/order/components/OrderDetail';
import useConfirmAction from '../../modules/modal/hooks/useConfirmAction';
import useRemoveOrder from '../../modules/order/hooks/useRemoveOrder';
import Button from '@/components/ui/Button';
import { XMarkIcon } from '@heroicons/react/24/outline';
import useAuth from '../../modules/Auth/useAuth';

const OrderDetailPage = ({ orderId }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { removeOrder } = useRemoveOrder();
  const router = useRouter();
  const { hasRole } = useAuth();
  const { order, loading } = useOrder({ orderId: orderId as string });

  const isDeletable = (status) => {
    return status === 'OPEN';
  };

  const handleOnClick = async () => {
    await confirmAction({
      message: formatMessage({
        id: 'delete_order_confirmation',
        defaultMessage:
          'This action might cause inconsistencies with other data that relates to it. Are you sure you want to delete this order? ',
      }),
      okText: formatMessage({
        id: 'delete_order',
        defaultMessage: 'Delete order',
      }),
      onConfirm: () => removeOrder({ orderId: orderId as string }),
      successMessage: formatMessage({
        id: 'order_deleted',
        defaultMessage: 'Order deleted successfully',
      }),
      onSuccess: () => router.push('/orders'),
    });
  };

  return (
    <div className="mt-5 max-w-full">
      <BreadCrumbs
        currentPageTitle={order?.orderNumber ? `#${order?.orderNumber}` : ''}
      />
      <PageHeader
        title={formatMessage(
          { id: 'order_title', defaultMessage: 'Order #{orderNumber}' },
          { orderNumber: order?.orderNumber || order?._id },
        )}
      />
      <div className="items-center flex min-w-full justify-end gap-3 flex-wrap">
        {order &&
        isDeletable(order.status) &&
        hasRole(IRoleAction.UpdateOrder) ? (
          <Button
            variant="danger"
            icon={<XMarkIcon className="h-5 w-5" />}
            text={formatMessage({ id: 'delete', defaultMessage: 'Delete' })}
            onClick={handleOnClick}
          />
        ) : null}
      </div>
      {loading ? <Loading variant="detail" /> : <OrderDetail order={order} />}
    </div>
  );
};

export default OrderDetailPage;
