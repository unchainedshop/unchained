import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { IEnrollment, IEnrollmentStatus } from '../../../gql/types';
import useFormatDateTime from '../../common/utils/useFormatDateTime';

const Notice = ({
  variant,
  children,
}: {
  variant: 'info' | 'warning';
  children: ReactNode;
}) => (
  <div
    className={clsx('my-2 rounded-md border p-3 text-sm', {
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300':
        variant === 'warning',
      'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300':
        variant === 'info',
    })}
  >
    {children}
  </div>
);

/** The dates on which the status of an enrollment changes by itself. */
const EnrollmentNotices = ({ enrollment }: { enrollment: IEnrollment }) => {
  const { formatMessage } = useIntl();
  const { formatDateTime } = useFormatDateTime();

  const { status, expires, resumeAt, minimumCommitmentEnd } = enrollment;
  const isTerminated = status === IEnrollmentStatus.Terminated;
  const formatDate = (date) =>
    formatDateTime(date, { dateStyle: 'full', timeStyle: 'short' });

  return (
    <>
      {expires && !isTerminated && (
        <Notice variant="warning">
          {formatMessage(
            {
              id: 'scheduled_termination',
              defaultMessage: 'Termination scheduled for {date}',
            },
            { date: formatDate(expires) },
          )}
        </Notice>
      )}
      {resumeAt && status === IEnrollmentStatus.Suspended && (
        <Notice variant="info">
          {formatMessage(
            {
              id: 'resumes_automatically',
              defaultMessage: 'Resumes automatically on {date}',
            },
            { date: formatDate(resumeAt) },
          )}
        </Notice>
      )}
      {minimumCommitmentEnd && !isTerminated && (
        <Notice variant="info">
          {formatMessage(
            {
              id: 'minimum_commitment',
              defaultMessage: 'Minimum commitment until {date}',
            },
            { date: formatDate(minimumCommitmentEnd) },
          )}
        </Notice>
      )}
    </>
  );
};

export default EnrollmentNotices;
