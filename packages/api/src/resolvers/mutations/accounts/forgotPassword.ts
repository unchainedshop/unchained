import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';

export default async function forgotPassword(
  root: never,
  { email }: { email: string },
  { services, userId }: Context,
) {
  // Don't log email to avoid PII in logs
  log('mutation forgotPassword', { userId });

  try {
    // An unknown address succeeds too, so the answer reveals no accounts
    await services.users.sendResetPasswordEmail(email);
    return { success: true };
  } catch {
    return { success: false };
  }
}
