import type { ReactNode } from 'react';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import Button from '@/components/ui/Button';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import JSONView from '@/components/ui/JSONView';
import {
  IEnrollment,
  IEnrollmentStatus,
  IRoleAction,
} from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import DetailField from '../../common/components/DetailField';
import defaultNextImageLoader from '../../common/utils/defaultNextImageLoader';
import useFormatDateTime from '../../common/utils/useFormatDateTime';
import { getInterfaceLabel } from '../../common/utils/utils';
import useTerminationReasons from '../hooks/useTerminationReasons';

interface EnrollmentInfoProps {
  enrollment: IEnrollment;
  /** Rendered next to the plan, left out if the plan can't be changed. */
  planSelect?: ReactNode;
  onSendEmail: () => void;
  onSetEndDate: () => void;
  onRemoveEndDate: () => void;
}

const EnrollmentInfo = ({
  enrollment,
  planSelect,
  onSendEmail,
  onSetEndDate,
  onRemoveEndDate,
}: EnrollmentInfoProps) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();
  const { hasRole } = useAuth();
  const terminationReasons = useTerminationReasons();

  const { plan, payment, delivery, contact, billingAddress } = enrollment;

  const canManageEndDate =
    enrollment.status !== IEnrollmentStatus.Terminated &&
    hasRole(IRoleAction.ManageEnrollments);

  const addressLines = [
    [billingAddress?.firstName, billingAddress?.lastName],
    [billingAddress?.company],
    [billingAddress?.addressLine],
    [billingAddress?.addressLine2],
    [billingAddress?.postalCode, billingAddress?.city],
    [billingAddress?.regionCode, billingAddress?.countryCode],
  ]
    .map((parts) => parts.filter(Boolean).join(' '))
    .filter(Boolean);

  return (
    <section className="rounded-md border border-border-default bg-surface">
      <dl className="mx-auto grid max-w-7xl grid-cols-1 gap-x-6 gap-y-4 px-4 py-4 sm:grid-cols-2 sm:gap-y-8 sm:px-6 lg:grid-cols-3 lg:gap-x-8 lg:px-8">
        <div className="flex flex-col gap-x-8 gap-y-4 sm:col-span-2 lg:col-span-3 lg:flex-row">
          <div className="flex flex-auto flex-col gap-y-8">
            <div className="relative h-48 w-full rounded-lg">
              <ImageWithFallback
                loader={defaultNextImageLoader}
                src={plan?.product?.media?.[0]?.file?.url}
                alt={plan?.product?.texts?.title}
                layout="fill"
                objectFit="contain"
              />
            </div>
            <DetailField
              label={formatMessage({
                id: 'product_title',
                defaultMessage: 'Product',
              })}
            >
              {plan?.product?.texts?.title}
            </DetailField>
            <DetailField
              label={formatMessage({
                id: 'product_quantity',
                defaultMessage: 'Quantity',
              })}
            >
              {plan?.quantity}
            </DetailField>
          </div>
          {planSelect && (
            <DetailField
              className="flex-auto lg:border-0 lg:pt-0"
              label={formatMessage({
                id: 'change_plan',
                defaultMessage: 'Change Plan',
              })}
            >
              {planSelect}
            </DetailField>
          )}
          <div className="flex-auto">
            <JSONView
              disabled
              className="mt-1 block w-full max-w-full resize-none rounded-md border-1 border-border-default bg-surface-input shadow-xs dark:text-slate-200 sm:text-sm"
              value={JSON.stringify(
                (plan?.configuration || []).map(
                  ({ __typename, ...rest }: any) => rest,
                ),
                null,
                2,
              )}
            />
          </div>
        </div>

        <DetailField
          label={formatMessage({
            id: 'payment_provider',
            defaultMessage: 'Payment provider',
          })}
        >
          {payment?.provider && (
            <Link
              href={`/payment-provider?paymentProviderId=${payment.provider._id}`}
              className="text-text-primary hover:underline"
            >
              {getInterfaceLabel(payment.provider.interface)}
            </Link>
          )}
        </DetailField>

        <DetailField
          label={formatMessage({
            id: 'delivery_provider',
            defaultMessage: 'Delivery Provider',
          })}
        >
          {delivery?.provider && (
            <Link
              href={`/delivery-provider?deliveryProviderId=${delivery.provider._id}`}
              className="text-text-primary hover:underline"
            >
              {getInterfaceLabel(delivery.provider.interface)}
            </Link>
          )}
        </DetailField>

        {contact && (
          <DetailField
            label={formatMessage({ id: 'contact', defaultMessage: 'Contact' })}
          >
            <span className="block">{contact.telNumber}</span>
            <span className="block break-words">{contact.emailAddress}</span>
            {contact.emailAddress && hasRole(IRoleAction.UpdateEnrollment) && (
              <Button
                size="sm"
                text={formatMessage({
                  id: 'send_email_button',
                  defaultMessage: 'Send Email',
                })}
                onClick={onSendEmail}
              />
            )}
          </DetailField>
        )}

        <DetailField
          label={formatMessage({
            id: 'contract_start',
            defaultMessage: 'Contract start',
          })}
        >
          {enrollment.contractStartDate
            ? formatDateTime(enrollment.contractStartDate, {
                dateStyle: 'medium',
              })
            : '-'}
        </DetailField>

        <DetailField
          label={formatMessage({ id: 'end_date', defaultMessage: 'End Date' })}
        >
          <span className="block">
            {enrollment.expires
              ? formatDateTime(enrollment.expires, { dateStyle: 'medium' })
              : formatMessage({
                  id: 'renews_automatically',
                  defaultMessage: 'Renews automatically',
                })}
          </span>
          {canManageEndDate && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                text={
                  enrollment.expires
                    ? formatMessage({ id: 'change', defaultMessage: 'Change' })
                    : formatMessage({
                        id: 'set_end_date_header',
                        defaultMessage: 'Set end date',
                      })
                }
                onClick={onSetEndDate}
              />
              {enrollment.expires && (
                <Button
                  size="sm"
                  variant="secondary"
                  text={formatMessage({
                    id: 'remove_end_date',
                    defaultMessage: 'Remove end date',
                  })}
                  onClick={onRemoveEndDate}
                />
              )}
            </div>
          )}
        </DetailField>

        {enrollment.cancellationReason && (
          <DetailField
            label={formatMessage({
              id: 'cancellation_reason',
              defaultMessage: 'Cancellation reason',
            })}
          >
            <span className="block">
              {terminationReasons[enrollment.cancellationReason]}
            </span>
            {enrollment.cancellationComment && (
              <span className="block">{enrollment.cancellationComment}</span>
            )}
          </DetailField>
        )}

        <DetailField
          label={formatMessage({
            id: 'billing_address',
            defaultMessage: 'Billing address',
          })}
        >
          {addressLines.length > 0 && (
            <address className="not-italic">
              {addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          )}
        </DetailField>
      </dl>
    </section>
  );
};

export default EnrollmentInfo;
