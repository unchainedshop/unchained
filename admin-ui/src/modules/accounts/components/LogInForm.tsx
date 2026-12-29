import Link from 'next/link';
import { useIntl } from 'react-intl';
import FormErrors from '@/components/ui/form/FormErrors';
import FormWrapper from '../../common/components/FormWrapper';
import Form from '../../forms/components/Form';
import useUnchainedContext from '../../UnchainedContext/useUnchainedContext';
import useLogInForm, { LOG_IN_STEPS } from '../hooks/useLogInForm';
import LogInFields from './LogInFields';

const BUTTON_CLASS_NAME =
  'group relative flex w-full justify-center rounded-md border py-2 px-4 text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-focus-ring focus:ring-offset-2';
const PRIMARY_BUTTON_CLASS_NAME = `${BUTTON_CLASS_NAME} border-transparent bg-accent text-text-on-accent hover:bg-accent-hover`;
const LINK_CLASS_NAME =
  'text-sm font-medium text-text-secondary hover:text-text-primary';

const LockIcon = () => (
  <span className="absolute inset-y-0 left-0 flex items-center pl-3">
    <svg
      className="h-5 w-5 text-text-on-accent"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
        clipRule="evenodd"
      />
    </svg>
  </span>
);

const LogInForm = () => {
  const { formatMessage } = useIntl();
  const { singleSignOnURL, loginCodeEnabled } = useUnchainedContext();
  const { form, step, previousStep } = useLogInForm();

  return (
    <div className="flex min-h-screen items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-4 text-center">
        <div>
          <h2 className="text-center text-3xl text-text-primary">
            {formatMessage({
              id: 'login_header',
              defaultMessage: 'Log in to your account',
            })}
          </h2>
          {loginCodeEnabled && (
            <Link
              href="/login-code"
              className={`mt-2 inline-block ${LINK_CLASS_NAME}`}
            >
              {formatMessage({
                id: 'login_with_code',
                defaultMessage: 'Log in with a code',
              })}
            </Link>
          )}
        </div>
        <FormWrapper>
          <Form
            form={form}
            className="space-y-6 px-4 pb-5 pt-3 sm:rounded-lg sm:px-10"
          >
            <LogInFields step={step} />
            <FormErrors />
            <div className="flex items-center gap-4 mt-4">
              {step !== LOG_IN_STEPS.USERNAME && (
                <button
                  type="button"
                  id="previous-button"
                  name="previous-button"
                  onClick={previousStep}
                  className={`${BUTTON_CLASS_NAME} border-border-default bg-surface-raised text-text-secondary`}
                >
                  {formatMessage({
                    id: 'previous',
                    defaultMessage: 'Previous',
                  })}
                </button>
              )}
              <button
                type="submit"
                id="submit"
                disabled={form.api.isSubmitting}
                name="submit"
                className={PRIMARY_BUTTON_CLASS_NAME}
              >
                <LockIcon />
                {formatMessage({ id: 'continue', defaultMessage: 'Continue' })}
              </button>
              {singleSignOnURL && step !== LOG_IN_STEPS.PASSWORD && (
                <a href={singleSignOnURL} className={PRIMARY_BUTTON_CLASS_NAME}>
                  <LockIcon />
                  {formatMessage({
                    id: 'continue_with_sso',
                    defaultMessage: 'Login with SSO',
                  })}
                </a>
              )}
            </div>

            <div className="text-sm text-text-muted">
              {formatMessage({
                id: 'create_new_account',
                defaultMessage: 'Create new account?',
              })}
              <Link href="/sign-up" className={`ml-2 ${LINK_CLASS_NAME}`}>
                {formatMessage({ id: 'sign_up', defaultMessage: 'Sign up' })}
              </Link>
            </div>
          </Form>
        </FormWrapper>
      </div>
    </div>
  );
};

export default LogInForm;
