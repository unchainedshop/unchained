import { useIntl } from 'react-intl';
import { IRoleAction } from '../../../gql/types';

import Button from '@/components/ui/Button';
import OrderDetailItem from './OrderDetailItem';

import OrderDetailBilling from './OrderDetailBilling';
import OrderDetailPayment from './OrderDetailPayment';
import OrderDetailDelivery from './OrderDetailDelivery';
import OrderDetailAddresses from './OrderDetailAddresses';
import DiscountList from './DiscountList';
import useStatusTypes from '../../common/hooks/useStatusTypes';

import useConfirmOrder from '../hooks/useConfirmOrder';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import StatusProgress from '../../common/components/StatusProgress';
import OrderDetailHeader from './OrderDetailHeader';
import useRejectOrder from '../hooks/useRejectOrder';
import useAuth from '../../Auth/useAuth';
import PluginSlot from '../../plugins/PluginSlot';
import getOrderActionErrorMessage from '../getOrderActionErrorMessage';

const isWaitingForConfirmation = (order) => {
  return order?.status === 'PENDING';
};

const OrderDetail = ({ order }) => {
  const { formatMessage } = useIntl();
  const confirmAction = useConfirmAction();
  const { confirmOrder } = useConfirmOrder();
  const { rejectOrder } = useRejectOrder();
  const { hasRole } = useAuth();

  const { statusTypes: orderStatusType } = useStatusTypes('OrderStatus');

  if (!order) return null;

  const isCart = order?.status === 'OPEN' || !order?.orderNumber;

  const onConfirmOrder = async () => {
    await confirmAction({
      variant: 'info',
      headerText: formatMessage({
        id: 'confirm_order_alert_header',
        defaultMessage: 'Confirm order?',
      }),
      message: formatMessage({
        id: 'confirm_order_alert_message',
        defaultMessage: 'This will mark order as confirmed',
      }),
      okText: formatMessage({
        id: 'confirm_order_alert_button',
        defaultMessage: 'Confirm',
      }),
      onConfirm: () => confirmOrder({ orderId: order._id }),
      successMessage: formatMessage({
        id: 'order_confirmed_success',
        defaultMessage: 'Order confirmed successfully',
      }),
      getErrorMessage: getOrderActionErrorMessage,
    });
  };

  const onRejectOrder = async () => {
    await confirmAction({
      headerText: formatMessage({
        id: 'reject_order_alert_header',
        defaultMessage: 'Reject order?',
      }),
      okText: formatMessage({
        id: 'reject_order_alert_button',
        defaultMessage: 'Reject',
      }),
      onConfirm: () => rejectOrder({ orderId: order._id }),
      successMessage: formatMessage({
        id: 'order_reject_success',
        defaultMessage: 'Order rejected successfully',
      }),
      getErrorMessage: getOrderActionErrorMessage,
    });
  };

  const timeline = {
    OPEN: {
      id: 1,
      content: 'created',
      visible: true,
    },
    PENDING: {
      id: 2,
      content: 'ordered',
      Component: isWaitingForConfirmation(order) && (
        <>
          {hasRole(IRoleAction.MarkOrderConfirmed) && (
            <Button
              id="confirm_order"
              size="sm"
              text={formatMessage({
                id: 'confirm_order',
                defaultMessage: 'Confirm order',
              })}
              onClick={onConfirmOrder}
            />
          )}
          {hasRole(IRoleAction.MarkOrderRejected) && (
            <Button
              id="reject_order"
              size="sm"
              variant="danger"
              text={formatMessage({
                id: 'reject_order',
                defaultMessage: 'Reject order',
              })}
              onClick={onRejectOrder}
            />
          )}
        </>
      ),
      visible: true,
    },
    REJECTED: {
      id: 3,
      content: 'rejected',
      visible: order?.status === 'REJECTED',
    },
    CONFIRMED: {
      id: 4,
      content: 'confirmed',
      visible: order?.status !== 'REJECTED',
    },
    FULFILLED: {
      id: 5,
      content: 'fulfilled',
      visible: order?.status !== 'REJECTED',
    },
  };

  return (
    <div className="space-y-4 lg:gap-10 dark:text-slate-200">
      <div>
        <OrderDetailHeader order={order} />
      </div>

      {!isCart && (
        <div className="mt-10">
          <OrderDetailAddresses order={order} />
        </div>
      )}

      <div className="mt-20 lg:grid lg:grid-cols-2 lg:gap-10">
        <div>
          <div className="mb-6 text-xl dark:text-slate-400">
            {formatMessage({
              id: 'items_purchased',
              defaultMessage: 'Items purchased',
            })}
          </div>
          <div className="flex gap-5 flex-col">
            {order?.items.map((item) => {
              return <OrderDetailItem key={item._id} item={item} />;
            })}
          </div>
        </div>
        <div>
          <OrderDetailBilling order={order} />
        </div>
      </div>

      <div className="mt-20">
        <StatusProgress
          data={order}
          statusTypes={orderStatusType}
          timeline={timeline}
        />
      </div>

      {!isCart && (
        <div className="mt-10 lg:mt-30 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-10">
          <OrderDetailDelivery order={order} />
          <OrderDetailPayment order={order} />
          <DiscountList discounts={order?.discounts} />
        </div>
      )}

      <PluginSlot slot="order:tabs" entityId={order._id}>
        {(Component, config, manifest) => (
          <div className="mt-10">
            <Component order={order} entityId={order._id} />
          </div>
        )}
      </PluginSlot>
    </div>
  );
};

export default OrderDetail;
