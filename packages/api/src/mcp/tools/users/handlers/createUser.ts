import type { Context } from '../../../../context.ts';
import type { Params } from '../schemas.ts';
import { getNormalizedUserDetails } from '../../../utils/getNormalizedUserDetails.ts';
import { userCreationError } from '../../../../resolvers/userCreationError.ts';

export default async function createUser(context: Context, params: Params<'CREATE'>) {
  const { username, email, password, profile } = params;

  try {
    const user = await context.services.users.createUser({
      username,
      email,
      password,
      profile,
      initialPassword: false,
    } as any);

    return { user: await getNormalizedUserDetails(user._id, context) };
  } catch (e) {
    throw userCreationError(e, params);
  }
}
