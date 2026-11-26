import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';

export default async function sendEnrollmentEmail(
  context: Context,
  params: Params<'SEND_ENROLLMENT_EMAIL'>,
) {
  return { success: await context.services.users.sendResetPasswordEmail(params.email, true) };
}
