import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';
import { getNormalizedUserDetails } from '../../../utils/getNormalizedUserDetails.ts';
import { userCreationError } from '../../../../resolvers/userCreationError.ts';

export default async function enrollUser(context: Context, params: Params<'ENROLL'>) {
  const { email, profile, password } = params;

  try {
    const user = await context.services.users.createUser(
      {
        email,
        password: password || null,
        profile,
        initialPassword: true,
      } as any,
      { skipMessaging: !!password },
    );
    return { user: await getNormalizedUserDetails(user._id, context) };
  } catch (e) {
    throw userCreationError(e, params);
  }
}
