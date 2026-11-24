import type { Modules } from '../modules.ts';
import { addMessageService } from './addMessage.ts';

export async function sendVerificationEmailService(this: Modules, userId: string, email: string) {
  const accountAction = await this.users.createVerificationToken(userId, email);
  await addMessageService.bind(this)('ACCOUNT_ACTION', {
    recipientEmail: accountAction.address,
    ...accountAction,
  });
}
