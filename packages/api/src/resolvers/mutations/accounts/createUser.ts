import type { UserRegistrationData } from '@unchainedshop/core-users';
import type { Context } from '../../../context.ts';
import { log } from '@unchainedshop/logger';
import { PasswordOrWebAuthnPublicKeyRequiredError } from '../../../errors.ts';
import { userCreationError } from '../../userCreationError.ts';

export default async function createUser(root: never, params: UserRegistrationData, context: Context) {
  const { userId } = context;

  log('mutation createUser', { email: params.email, username: params.username, userId });

  if (!params.password && !params.webAuthnPublicKeyCredentials) {
    throw new PasswordOrWebAuthnPublicKeyRequiredError({ username: params?.username });
  }

  try {
    const usersCountBeforeCreation = await context.modules.users.count({
      includeDeleted: true,
      includeGuests: true,
    });

    const user = await context.services.users.createUser(
      {
        ...params,
        initialPassword: false,
        roles: usersCountBeforeCreation === 0 ? ['admin'] : [],
      },
      {
        lastLogin: {
          remoteAddress: context.remoteAddress,
          remotePort: context.remotePort,
          userAgent: context.getHeader('user-agent'),
          locale: context.locale?.baseName,
          countryCode: context.countryCode,
        },
      },
    );

    await context.services.orders.nextUserCart({ user, countryCode: context.countryCode });

    return context.login(user);
  } catch (e) {
    throw userCreationError(e, params);
  }
}
