import Link from 'next/link';
import { useIntl } from 'react-intl';
import PasswordField from '@/components/ui/form/PasswordField';
import TextField from '@/components/ui/form/TextField';
import useFormContext from '../../forms/hooks/useFormContext';
import { LOG_IN_STEPS } from '../hooks/useLogInForm';

/** The fields the current step of the login asks for. */
const LogInFields = ({ step }: { step: number }) => {
  const { formatMessage } = useIntl();
  const { rhf } = useFormContext();

  if (step !== LOG_IN_STEPS.PASSWORD)
    return (
      <TextField
        id="username-or-email"
        name="usernameOrEmail"
        className="mt-1"
        type="text"
        autoComplete="on"
        autoFocus
        required
        label={formatMessage({
          id: 'username_or_email',
          defaultMessage: 'Username/Email',
        })}
      />
    );

  return (
    <>
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={rhf?.getValues('usernameOrEmail') || ''}
        readOnly
        hidden
      />
      <PasswordField
        id="password"
        name="password"
        autoComplete="current-password"
        autoFocus
        required
        label={formatMessage({ id: 'password', defaultMessage: 'Password' })}
      />
      <div className="my-1 text-sm sm:my-0 text-left">
        <Link
          href="/account/forgot-password"
          className="font-medium text-text-secondary hover:text-text-primary"
        >
          {formatMessage({
            id: 'forget_password',
            defaultMessage: 'Forgot your password?',
          })}
        </Link>
      </div>
    </>
  );
};

export default LogInFields;
