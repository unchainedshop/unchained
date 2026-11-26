import type { Modules } from '../modules.ts';
import { addMessageService } from './addMessage.ts';

export async function sendVerificationEmailService(this: Modules, email: string): Promise<boolean> {
  const user = await this.users.findUserByEmail(email);
  if (!user) return false;
  const accountAction = await this.users.createVerificationToken(user._id, email);
  await addMessageService.bind(this)('ACCOUNT_ACTION', {
    recipientEmail: accountAction.address,
    ...accountAction,
  });
  return true;
}
