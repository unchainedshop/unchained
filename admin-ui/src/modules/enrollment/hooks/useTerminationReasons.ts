import { useIntl } from 'react-intl';
import { IEnrollmentTerminationReason } from '../../../gql/types';

const useTerminationReasons = (): Record<
  IEnrollmentTerminationReason,
  string
> => {
  const { formatMessage } = useIntl();

  return {
    [IEnrollmentTerminationReason.UserRequested]: formatMessage({
      id: 'termination_reason_user_requested',
      defaultMessage: 'Requested by the customer',
    }),
    [IEnrollmentTerminationReason.PaymentFailed]: formatMessage({
      id: 'termination_reason_payment_failed',
      defaultMessage: 'Payment failed',
    }),
    [IEnrollmentTerminationReason.Expired]: formatMessage({
      id: 'termination_reason_expired',
      defaultMessage: 'Expired',
    }),
    [IEnrollmentTerminationReason.AdminAction]: formatMessage({
      id: 'termination_reason_admin_action',
      defaultMessage: 'Administrative action',
    }),
    [IEnrollmentTerminationReason.Other]: formatMessage({
      id: 'termination_reason_other',
      defaultMessage: 'Other',
    }),
  };
};

export default useTerminationReasons;
