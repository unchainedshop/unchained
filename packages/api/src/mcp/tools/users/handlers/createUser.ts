import type { Context } from '../../../../context.ts';
import {
  EmailAlreadyExistsError,
  UsernameAlreadyExistsError,
  PasswordInvalidError,
  AuthOperationFailedError,
} from '../../../../errors.ts';
import type { Params } from '../schemas.ts';
import { getNormalizedUserDetails } from '../../../utils/getNormalizedUserDetails.ts';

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
    if (e.cause === 'EMAIL_INVALID') throw new EmailAlreadyExistsError({ email: params?.email });
    else if (e.cause === 'USERNAME_INVALID')
      throw new UsernameAlreadyExistsError({ username: params?.username });
    else if (e.cause === 'PASSWORD_INVALID')
      throw new PasswordInvalidError({ username: params?.username });
    else throw new AuthOperationFailedError({ username: params?.username, email: params.email });
  }
}
