import type { Modules } from '../modules.ts';
import { addMessageService } from './addMessage.ts';

export async function sendResetPasswordEmailService(
  this: Modules,
  email: string,
  isEnrollment = false,
): Promise<boolean> {
  const user = await this.users.findUserByEmail(email);
  if (!user) return false;
  const accountAction = await this.users.createResetToken(user._id, email, isEnrollment);
  await addMessageService.bind(this)('ACCOUNT_ACTION', {
    recipientEmail: accountAction.address,
    ...accountAction,
  });
  return true;
}
