import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';

export default async function sendVerificationEmail(
  context: Context,
  params: Params<'SEND_VERIFICATION_EMAIL'>,
) {
  const targetEmail = params.email || context.user?.emails?.[0]?.address;
  if (!targetEmail) {
    throw new Error('No email provided or user has no email');
  }
  return { success: await context.services.users.sendVerificationEmail(targetEmail) };
}
