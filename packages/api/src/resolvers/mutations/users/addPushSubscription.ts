import { log } from '@unchainedshop/logger';
import { PushSubscriptionInvalidError } from '../../../errors.ts';
import type { Context } from '../../../context.ts';

const addPushSubscription = async (
  _,
  { subscription, unsubscribeFromOtherUsers = false },
  context: Context,
) => {
  const { modules, userId } = context;
  const userAgent = context.getHeader('user-agent') || '';
  log(`mutation addPushSubscription ${userAgent}`, { userId });

  try {
    await modules.users.addPushSubscription(userId!, subscription, {
      userAgent,
      unsubscribeFromOtherUsers,
    });
  } catch (e) {
    if (e.cause === 'PUSH_SUBSCRIPTION_INVALID') throw new PushSubscriptionInvalidError({ userId });
    throw e;
  }

  return modules.users.findUserById(userId!);
};

export default addPushSubscription;
