import { useState } from 'react';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';
import useForm, {
  OnSubmitSuccessType,
  OnSubmitType,
} from '../../forms/hooks/useForm';
import useGenerateLoginCredentials from './useGenerateLoginCredentials';
import useLoginWithPassword from './useLoginWithPassword';
import useLoginWithWebAuthn from './useLoginWithWebAuthn';

export const LOG_IN_STEPS = {
  USERNAME: 1,
  PASSWORD: 2,
  TWO_FACTOR: 3,
};

/** Asks for the username first, and for the password if there is no passkey. */
const useLogInForm = () => {
  const { formatMessage } = useIntl();
  const router = useRouter();
  const { logInWithPassword } = useLoginWithPassword();
  const { loginWithWebAuthn } = useLoginWithWebAuthn();
  const { generateLoginCredentials } = useGenerateLoginCredentials();
  const [step, setStep] = useState(LOG_IN_STEPS.USERNAME);

  const logInWithWebAuth = async (username: string) => {
    const webAuthnPublicKeyCredentials = await generateLoginCredentials({
      username,
    });
    if (webAuthnPublicKeyCredentials) {
      const { data, error } = await loginWithWebAuthn({
        webAuthnPublicKeyCredentials,
      });
      if (data?.loginWithWebAuthn) return { success: true, error };
    }
    return { success: false, error: null };
  };

  const onSubmit: OnSubmitType = async ({ usernameOrEmail, password }) => {
    if (step === LOG_IN_STEPS.USERNAME) {
      const { success, error } = await logInWithWebAuth(usernameOrEmail);
      if (error) return { success: true, error };
      if (!success) setStep(LOG_IN_STEPS.PASSWORD);
      return { success: false };
    }

    const { data, error } = await logInWithPassword({
      usernameOrEmail,
      password,
    });
    if (!error) {
      const { _id } = data.loginWithPassword;
      return { success: Boolean(_id), ...data.loginWithPassword };
    }
    if (
      step === LOG_IN_STEPS.PASSWORD &&
      error?.message?.includes('2FA code required')
    ) {
      setStep(LOG_IN_STEPS.TWO_FACTOR);
      return { success: false };
    }
    return { success: false, error };
  };

  const onSubmitSuccess: OnSubmitSuccessType = async (_success, userData) => {
    toast.success(
      formatMessage(
        { id: 'welcome_user', defaultMessage: 'Welcome back, {name}!' },
        {
          name:
            userData?.username ||
            userData?.displayName ||
            userData?.profile?.displayName ||
            'there',
        },
      ),
    );
    router.push('/');
    return true;
  };

  const getSubmitErrorMessage = (error) => {
    const message = error?.message?.toLowerCase() || '';
    if (message.includes('invalid credentials'))
      return formatMessage({
        id: 'invalid_credential_error',
        defaultMessage: 'Invalid credential, please try again',
      });
    if (message.includes('no password set'))
      return formatMessage({
        id: 'user_password_not_set',
        defaultMessage: 'User password not set',
      });
    if (message.includes('is not valid json'))
      return formatMessage({
        id: 'connection_to_server_error',
        defaultMessage:
          'Currently not connected to unchained engine, please check your connection to server and try again.',
      });
    return '';
  };

  const form = useForm({
    submit: onSubmit,
    onSubmitSuccess,
    getSubmitErrorMessage,
    initialValues: { usernameOrEmail: null, password: null },
  });

  return { form, step, previousStep: () => setStep(step - 1) };
};

export default useLogInForm;
