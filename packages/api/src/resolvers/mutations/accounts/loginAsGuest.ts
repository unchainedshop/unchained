import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';

export default async function loginAsGuest(root: never, _: any, context: Context) {
  log('mutation loginAsGuest');

  const guestname = `guest-${crypto.randomUUID()}`;
  const user = await context.services.users.createUser(
    {
      email: `${guestname}@unchained.local`,
      guest: true,
      password: null,
      initialPassword: true,
    },
    {
      skipMessaging: true,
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
}
