import { createLogger, log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import {
  PaymentProviderNotFoundError,
  InvalidIdError,
  OrderPaymentConfigurationError,
  publicMessage,
} from '../../../errors.ts';
import { PaymentDirector } from '@unchainedshop/core';

const logger = createLogger('unchained:api');

export default async function signPaymentProviderForCredentialRegistration(
  root: never,
  params: { paymentProviderId: string; transactionContext: any },
  context: Context,
) {
  const { modules, userId } = context;
  const { paymentProviderId, transactionContext } = params;

  log(`mutation signPaymentProviderForCredentialRegistration ${paymentProviderId}`, { userId });

  if (!paymentProviderId) throw new InvalidIdError({ paymentProviderId });

  const provider = await modules.payment.paymentProviders.findProvider({
    paymentProviderId,
  });
  if (!provider) throw new PaymentProviderNotFoundError({ paymentProviderId });

  try {
    const actions = await PaymentDirector.actions(
      provider,
      {
        userId,
        transactionContext,
      },
      context,
    );
    return await actions.sign();
  } catch (error) {
    logger.error(error, { userId, paymentProviderId });
    throw new OrderPaymentConfigurationError({ paymentProviderId, message: publicMessage(error) });
  }
}
