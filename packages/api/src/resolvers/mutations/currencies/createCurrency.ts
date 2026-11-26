import { log } from '@unchainedshop/logger';
import type { Currency } from '@unchainedshop/core-currencies';
import type { Context } from '../../../context.ts';
import { currencyDecimalsError } from '../../currencyDecimalsError.ts';

export default async function createCurrency(
  root: never,
  { currency }: { currency: Currency },
  { userId, modules }: Context,
) {
  log('mutation createCurrency', { userId });
  try {
    const currencyId = await modules.currencies.create({
      ...currency,
    });
    return await modules.currencies.findCurrency({ currencyId });
  } catch (error) {
    throw currencyDecimalsError(error);
  }
}
