import {
  AuthOperationFailedError,
  EmailAlreadyExistsError,
  PasswordInvalidError,
  UsernameAlreadyExistsError,
  UsernameOrEmailRequiredError,
  WebAuthnVerificationFailedError,
} from '../errors.ts';

export const userCreationError = (e, { username, email }: { username?: string; email?: string }) => {
  if (e.cause === 'USERNAME_OR_EMAIL_REQUIRED') return new UsernameOrEmailRequiredError({});
  if (e.cause === 'EMAIL_INVALID') return new EmailAlreadyExistsError({ email });
  if (e.cause === 'USERNAME_INVALID') return new UsernameAlreadyExistsError({ username });
  if (e.cause === 'PASSWORD_INVALID') return new PasswordInvalidError({ username });
  if (e.cause === 'WEBAUTHN_INVALID') return new WebAuthnVerificationFailedError({ username });
  return new AuthOperationFailedError({ username, email });
};
