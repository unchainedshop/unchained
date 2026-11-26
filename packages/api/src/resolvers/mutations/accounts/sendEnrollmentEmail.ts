import { log } from '@unchainedshop/logger';
import { UserNotFoundError } from '../../../errors.ts';
import type { Context } from '../../../context.ts';

export default async function sendEnrollmentEmail(
  root: never,
  { email }: { email: string },
  { services, userId }: Context,
) {
  log('mutation sendEnrollmentEmail', { email, userId });

  let sent: boolean;
  try {
    sent = await services.users.sendResetPasswordEmail(email, true);
  } catch {
    return { success: false };
  }
  if (!sent) throw new UserNotFoundError({ email });
  return { success: true };
}
