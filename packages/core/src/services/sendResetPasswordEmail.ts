import type { Modules } from '../modules.ts';
import { addMessageService } from './addMessage.ts';

export async function sendResetPasswordEmailService(
  this: Modules,
  userId: string,
  email: string,
  isEnrollment = false,
) {
  const accountAction = await this.users.createResetToken(userId, email, isEnrollment);
  await addMessageService.bind(this)('ACCOUNT_ACTION', {
    recipientEmail: accountAction.address,
    ...accountAction,
  });
}
