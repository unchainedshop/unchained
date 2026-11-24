import { userSettings, type UserRegistrationData } from '@unchainedshop/core-users';
import type { Modules } from '../modules.ts';
import { sendResetPasswordEmailService } from './sendResetPasswordEmail.ts';
import { sendVerificationEmailService } from './sendVerificationEmail.ts';

export async function createUserService(
  this: Modules,
  userData: UserRegistrationData,
  { skipMessaging = false }: { skipMessaging?: boolean } = {},
) {
  const userId = await this.users.createUser(userData);
  if (skipMessaging || !userSettings.autoMessagingAfterUserCreation) return userId;

  const email = (await this.users.findUserById(userId))?.emails?.[0]?.address;
  if (!email) return userId;

  try {
    if (!userData.password && !userData.webAuthnPublicKeyCredentials) {
      await sendResetPasswordEmailService.bind(this)(userId, email, true);
    } else {
      await sendVerificationEmailService.bind(this)(userId, email);
    }
  } catch {
    /**/
  }
  return userId;
}
