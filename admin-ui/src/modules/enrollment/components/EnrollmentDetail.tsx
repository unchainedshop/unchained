import { useIntl } from 'react-intl';
import Accordion from '@/components/ui/Accordion/Accordion';
import Button from '@/components/ui/Button';
import {
  IEnrollment,
  IEnrollmentStatus,
  IRoleAction,
} from '../../../gql/types';
import useAuth from '../../Auth/useAuth';
import StatusProgress from '../../common/components/StatusProgress';
import useStatusTypes from '../../common/hooks/useStatusTypes';
import useEnrollmentActions from '../hooks/useEnrollmentActions';
import EnrollmentDetailHeader from './EnrollmentDetailHeader';
import EnrollmentInfo from './EnrollmentInfo';
import EnrollmentNotices from './EnrollmentNotices';
import EnrollmentPlanSelect from './EnrollmentPlanSelect';
import SubscriptionList from './SubscriptionList';

const EnrollmentDetail = ({ enrollment }: { enrollment: IEnrollment }) => {
  const { formatMessage } = useIntl();
  const { hasRole } = useAuth();
  const { statusTypes } = useStatusTypes('EnrollmentStatus');
  const actions = useEnrollmentActions(enrollment);

  if (!enrollment) return null;

  const { status } = enrollment;

  const canChangePlan =
    status !== IEnrollmentStatus.Initial &&
    status !== IEnrollmentStatus.Terminated &&
    status !== IEnrollmentStatus.Suspended &&
    hasRole(IRoleAction.UpdateEnrollment);

  const timeline = {
    INITIAL: {
      id: 1,
      content: 'created',
      visible: true,
    },
    ACTIVE: {
      id: 2,
      content: 'updated',
      visible: true,
      Component: status === IEnrollmentStatus.Active &&
        hasRole(IRoleAction.ManageEnrollments) && (
          <Button
            size="sm"
            variant="secondary"
            text={formatMessage({ id: 'suspend', defaultMessage: 'Suspend' })}
            onClick={actions.suspend}
          />
        ),
    },
    SUSPENDED: {
      id: 3,
      content: 'updated',
      visible: true,
      Component: status === IEnrollmentStatus.Suspended &&
        hasRole(IRoleAction.ManageEnrollments) && (
          <Button
            size="sm"
            text={formatMessage({ id: 'resume', defaultMessage: 'Resume' })}
            onClick={actions.activate}
          />
        ),
    },
    PAUSED: {
      id: 4,
      content: 'updated',
      visible: true,
      Component: status === IEnrollmentStatus.Paused &&
        hasRole(IRoleAction.ManageEnrollments) && (
          <Button
            size="sm"
            text={formatMessage({ id: 'activate', defaultMessage: 'Activate' })}
            onClick={actions.activate}
          />
        ),
    },
    TERMINATED: {
      id: 5,
      content: 'updated',
      visible: true,
      Component: status !== IEnrollmentStatus.Terminated &&
        hasRole(IRoleAction.UpdateEnrollment) && (
          <Button
            size="sm"
            variant="danger"
            text={formatMessage({
              id: 'terminate_enrollment',
              defaultMessage: 'Terminate Enrollment',
            })}
            onClick={actions.terminate}
          />
        ),
    },
  };

  return (
    <>
      <EnrollmentDetailHeader enrollment={enrollment} />
      <EnrollmentNotices enrollment={enrollment} />
      <StatusProgress
        data={enrollment}
        statusTypes={statusTypes}
        timeline={timeline}
      />
      <div className="mt-6">
        <EnrollmentInfo
          enrollment={enrollment}
          planSelect={
            canChangePlan && (
              <EnrollmentPlanSelect onSelect={actions.changePlan} />
            )
          }
          onSendEmail={actions.sendEmail}
          onSetEndDate={actions.setEndDate}
          onRemoveEndDate={actions.removeEndDate}
        />
      </div>
      <Accordion
        data={[
          {
            header: formatMessage({ id: 'periods', defaultMessage: 'Periods' }),
            body: <SubscriptionList periods={enrollment.periods} />,
          },
        ]}
        headerCSS="inline-flex items-center justify-between w-full px-4 py-2 rounded-t-md border-border-default text-sm font-medium focus:z-10 focus:outline-hidden focus:ring-2 focus:ring-focus-ring"
      />
    </>
  );
};

export default EnrollmentDetail;
