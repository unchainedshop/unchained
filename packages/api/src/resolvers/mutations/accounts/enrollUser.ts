import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';

import type { UserRegistrationData } from '@unchainedshop/core-users';
import { userCreationError } from '../../userCreationError.ts';

export default async function enrollUser(root: never, params: UserRegistrationData, context: Context) {
  log('mutation enrollUser', { email: params.email, userId: context.userId });

  try {
    return await context.services.users.createUser(
      {
        ...params,
        initialPassword: true,
      },
      {
        skipMessaging: !!params.password,
      },
    );
  } catch (e) {
    throw userCreationError(e, params);
  }
}
