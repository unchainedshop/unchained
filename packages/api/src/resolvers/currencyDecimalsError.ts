import { CurrencyDecimalsError } from '../errors.ts';

export const currencyDecimalsError = (error) =>
  String(error.cause).startsWith('CURRENCY_DECIMALS')
    ? new CurrencyDecimalsError({ message: error.message, reason: error.cause })
    : error;
