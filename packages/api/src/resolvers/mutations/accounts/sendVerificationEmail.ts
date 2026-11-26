import { log } from '@unchainedshop/logger';
import { UserNotFoundError } from '../../../errors.ts';
import type { Context } from '../../../context.ts';

export default async function sendVerificationEmail(
  root: never,
  { email }: { email: string },
  { services, userId }: Context,
) {
  log('mutation sendVerificationEmail', { email, userId });

  let sent: boolean;
  try {
    sent = await services.users.sendVerificationEmail(email);
  } catch {
    return { success: false };
  }
  if (!sent) throw new UserNotFoundError({ email });
  return { success: true };
}
