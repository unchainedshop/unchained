import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';

export default async function sendEnrollmentEmail(
  context: Context,
  params: Params<'SEND_ENROLLMENT_EMAIL'>,
) {
  const { modules, services } = context;
  const { email } = params;
  const user = await modules.users.findUserByEmail(email);
  if (user) {
    await services.users.sendResetPasswordEmail(user._id, email, true);
  }
  return { success: !!user };
}
