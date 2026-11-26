import {
  type User,
  type UserLastLogin,
  type UserRegistrationData,
  userSettings,
} from '@unchainedshop/core-users';
import type { Modules } from '../modules.ts';
import { sendResetPasswordEmailService } from './sendResetPasswordEmail.ts';
import { sendVerificationEmailService } from './sendVerificationEmail.ts';

export async function createUserService(
  this: Modules,
  userData: UserRegistrationData,
  {
    skipMessaging = false,
    skipPasswordEnrollment = false,
    lastLogin,
  }: { skipMessaging?: boolean; skipPasswordEnrollment?: boolean; lastLogin?: UserLastLogin } = {},
) {
  if (!userData.username && !userData.email)
    throw new Error('Username or email is required', { cause: 'USERNAME_OR_EMAIL_REQUIRED' });
  const userId = await this.users.createUser(userData);

  const email =
    !skipMessaging &&
    userSettings.autoMessagingAfterUserCreation &&
    (await this.users.findUserById(userId))?.emails?.[0]?.address;
  if (email) {
    try {
      if (userData.password || userData.webAuthnPublicKeyCredentials) {
        await sendVerificationEmailService.bind(this)(userId, email);
      } else if (!skipPasswordEnrollment) {
        await sendResetPasswordEmailService.bind(this)(userId, email, true);
      }
    } catch {
      /**/
    }
  }

  return (
    lastLogin
      ? await this.users.updateHeartbeat(userId, lastLogin)
      : await this.users.findUserById(userId)
  ) as User;
}
