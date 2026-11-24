import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';
import { getNormalizedUserDetails } from '../../../utils/getNormalizedUserDetails.ts';

export default async function enrollUser(context: Context, params: Params<'ENROLL'>) {
  const { email, profile, password } = params;

  const userId = await context.services.users.createUser(
    {
      email,
      password: password || null,
      ...profile,
    },
    { skipMessaging: !!password },
  );
  return { user: await getNormalizedUserDetails(userId, context) };
}
