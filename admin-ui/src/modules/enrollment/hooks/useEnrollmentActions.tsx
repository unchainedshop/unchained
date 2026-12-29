import { format } from 'date-fns';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import { InboxIcon } from '@heroicons/react/24/outline';
import DatePickerField from '@/components/ui/form/DatePickerField';
import SelectField from '@/components/ui/form/SelectField';
import TextAreaField from '@/components/ui/form/TextAreaField';
import { IEnrollment, IEnrollmentStatus } from '../../../gql/types';
import useFormatDateTime from '../../common/utils/useFormatDateTime';
import useConfirmAction from '../../modal/hooks/useConfirmAction';
import useModal from '../../modal/hooks/useModal';
import EnrollmentActionForm from '../components/EnrollmentActionForm';
import useActivateEnrollment from './useActivateEnrollment';
import useSendEnrollmentEmail from './useSendEnrollmentEmail';
import useSuspendEnrollment from './useSuspendEnrollment';
import useTerminateEnrollment from './useTerminateEnrollment';
import useTerminationReasons from './useTerminationReasons';
import useUpdateEnrollmentExpires from './useUpdateEnrollmentExpires';
import useUpdateEnrollmentPlan from './useUpdateEnrollmentPlan';

const toDateTime = (date?: string | null) =>
  date ? new Date(`${date}T00:00`).toISOString() : null;

const toLocalDate = (dateTime: unknown) =>
  dateTime ? format(new Date(dateTime as string), 'yyyy-MM-dd') : null;

/** The dialogs that change an enrollment. Permissions are checked where they are offered. */
const useEnrollmentActions = (enrollment: IEnrollment) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();
  const { setModal } = useModal();
  const confirmAction = useConfirmAction();
  const terminationReasons = useTerminationReasons();
  const { activateEnrollment } = useActivateEnrollment();
  const { terminateEnrollment } = useTerminateEnrollment();
  const { suspendEnrollment } = useSuspendEnrollment();
  const { sendEnrollmentEmail } = useSendEnrollmentEmail();
  const { updateEnrollmentPlan } = useUpdateEnrollmentPlan();
  const { updateEnrollmentExpires } = useUpdateEnrollmentExpires();

  const activate = () =>
    confirmAction({
      variant: 'info',
      headerText: formatMessage({
        id: 'activate_header_title',
        defaultMessage: 'Activate subscription.',
      }),
      message: formatMessage({
        id: 'activate_header_conformation',
        defaultMessage: 'Are you sure you want to activate this subscription?',
      }),
      okText: formatMessage({
        id: 'activate_button',
        defaultMessage: 'Activate',
      }),
      onConfirm: () => activateEnrollment({ enrollmentId: enrollment._id }),
      successMessage: formatMessage({
        id: 'success_message',
        defaultMessage: 'Subscription successfully activated.',
      }),
    });

  const sendEmail = () =>
    confirmAction({
      variant: 'info',
      icon: (
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
          <InboxIcon
            className="h-6 w-6 text-slate-900 dark:text-blue-400"
            aria-hidden="true"
          />
        </div>
      ),
      headerText: formatMessage({
        id: 'send_activation_email_header',
        defaultMessage: 'Send Email.',
      }),
      message: formatMessage({
        id: 'send_activation_email_confirm',
        defaultMessage: 'Are you sure you want to send email?',
      }),
      okText: formatMessage({ id: 'send_button', defaultMessage: 'Send' }),
      onConfirm: async () => {
        const { data } = await sendEnrollmentEmail({
          email: enrollment.contact.emailAddress,
        });
        if (!data?.sendEnrollmentEmail?.success)
          throw new Error(
            formatMessage({
              id: 'terminate_enrollment_error',
              defaultMessage:
                'Failed when sending subscription activation email, please try again',
            }),
          );
      },
      successMessage: formatMessage({
        id: 'enrollment_success_message',
        defaultMessage: 'Subscription activation email sent',
      }),
    });

  const terminate = async () => {
    await setModal(
      <EnrollmentActionForm
        headerText={formatMessage({
          id: 'terminate_subscription',
          defaultMessage: 'Terminate subscription',
        })}
        message={formatMessage({
          id: 'terminate_enrollment_confirmation',
          defaultMessage:
            'Are you sure you want to terminate this subscription? ',
        })}
        submitText={formatMessage({
          id: 'terminate_subscription',
          defaultMessage: 'Terminate subscription',
        })}
        initialValues={{ reason: '', comment: '' }}
        onCancel={() => setModal('')}
        onSubmit={async ({ reason, comment }) => {
          const { data } = await terminateEnrollment({
            enrollmentId: enrollment._id,
            reason: reason || null,
            comment: comment || null,
          });
          const { status, expires } = data?.terminateEnrollment || {};
          toast.success(
            status === IEnrollmentStatus.Terminated
              ? formatMessage({
                  id: 'terminate_enrollment_success',
                  defaultMessage: 'Subscription terminated successfully',
                })
              : formatMessage(
                  {
                    id: 'scheduled_termination',
                    defaultMessage: 'Termination scheduled for {date}',
                  },
                  { date: formatDateTime(expires, { dateStyle: 'full' }) },
                ),
          );
          return { success: true };
        }}
      >
        <SelectField
          name="reason"
          label={formatMessage({
            id: 'cancellation_reason',
            defaultMessage: 'Cancellation reason',
          })}
          placeholder={formatMessage({
            id: 'cancellation_reason',
            defaultMessage: 'Cancellation reason',
          })}
          options={terminationReasons}
        />
        <TextAreaField
          name="comment"
          rows={3}
          label={formatMessage({
            id: 'cancellation_comment',
            defaultMessage: 'Comment',
          })}
        />
      </EnrollmentActionForm>,
    );
  };

  const suspend = async () => {
    await setModal(
      <EnrollmentActionForm
        headerText={formatMessage({
          id: 'suspend_header',
          defaultMessage: 'Suspend subscription.',
        })}
        message={formatMessage({
          id: 'suspend_confirmation',
          defaultMessage:
            'Are you sure you want to suspend this subscription? No new orders will be generated until it is resumed.',
        })}
        submitText={formatMessage({
          id: 'suspend_button',
          defaultMessage: 'Suspend',
        })}
        initialValues={{ resumeAt: null }}
        onCancel={() => setModal('')}
        onSubmit={async ({ resumeAt }) => {
          await suspendEnrollment({
            enrollmentId: enrollment._id,
            resumeAt: toDateTime(resumeAt),
          });
          toast.success(
            formatMessage({
              id: 'suspend_success',
              defaultMessage: 'Subscription suspended successfully.',
            }),
          );
          return { success: true };
        }}
      >
        <DatePickerField
          name="resumeAt"
          label={formatMessage({
            id: 'resume_at_label',
            defaultMessage: 'Resume automatically on (optional)',
          })}
        />
      </EnrollmentActionForm>,
    );
  };

  const setEndDate = async () => {
    await setModal(
      <EnrollmentActionForm
        headerText={formatMessage({
          id: 'set_end_date_header',
          defaultMessage: 'Set end date',
        })}
        message={formatMessage({
          id: 'set_end_date_message',
          defaultMessage:
            'The subscription ends on this date. Unlike a termination, no notice period or minimum commitment applies.',
        })}
        submitText={formatMessage({ id: 'save', defaultMessage: 'Save' })}
        initialValues={{ expires: toLocalDate(enrollment.expires) }}
        onCancel={() => setModal('')}
        onSubmit={async ({ expires }) => {
          await updateEnrollmentExpires({
            enrollmentId: enrollment._id,
            expires: toDateTime(expires),
          });
          toast.success(
            formatMessage({
              id: 'end_date_updated',
              defaultMessage: 'End date updated',
            }),
          );
          return { success: true };
        }}
      >
        <DatePickerField
          name="expires"
          required
          label={formatMessage({ id: 'end_date', defaultMessage: 'End date' })}
        />
      </EnrollmentActionForm>,
    );
  };

  const removeEndDate = () =>
    confirmAction({
      variant: 'info',
      headerText: formatMessage({
        id: 'remove_end_date',
        defaultMessage: 'Remove end date',
      }),
      message: formatMessage({
        id: 'remove_end_date_message',
        defaultMessage: 'The subscription renews again until it is terminated.',
      }),
      okText: formatMessage({
        id: 'remove_end_date',
        defaultMessage: 'Remove end date',
      }),
      onConfirm: () =>
        updateEnrollmentExpires({
          enrollmentId: enrollment._id,
          expires: null,
        }),
      successMessage: formatMessage({
        id: 'end_date_updated',
        defaultMessage: 'End date updated',
      }),
    });

  const changePlan = (plan: { value: string; label: string }) =>
    confirmAction({
      variant: 'info',
      headerText: formatMessage({
        id: 'change_plan_header',
        defaultMessage: 'Change subscription plan',
      }),
      message: formatMessage(
        {
          id: 'change_plan_confirmation',
          defaultMessage:
            'Change the plan to "{plan}"? It applies from the next billing period on.',
        },
        { plan: plan.label },
      ),
      okText: formatMessage({
        id: 'change_plan_button',
        defaultMessage: 'Change Plan',
      }),
      onConfirm: () =>
        updateEnrollmentPlan({
          enrollmentId: enrollment._id,
          plan: {
            productId: plan.value,
            quantity: enrollment.plan?.quantity || 1,
          },
        }),
      successMessage: formatMessage({
        id: 'change_plan_success',
        defaultMessage: 'Plan changed successfully.',
      }),
    });

  return {
    activate,
    suspend,
    terminate,
    setEndDate,
    removeEndDate,
    changePlan,
    sendEmail,
  };
};

export default useEnrollmentActions;
