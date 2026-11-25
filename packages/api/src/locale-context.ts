import { resolveBestSupported, resolveBestCurrency } from '@unchainedshop/utils';
import type { UnchainedCore, UnchainedRequestContext } from '@unchainedshop/core';
import type { UnchainedHTTPServerContext } from './context.ts';
import { createLogger } from '@unchainedshop/logger';
const logger = createLogger('unchained:api');

export type UnchainedLocaleContext = Pick<
  UnchainedRequestContext,
  'countryCode' | 'locale' | 'currencyCode'
>;

export const getLocaleContext = async (
  {
    getHeader,
  }: {
    getHeader: UnchainedHTTPServerContext['getHeader'];
  },
  unchainedAPI: UnchainedCore,
): Promise<UnchainedLocaleContext> => {
  const [allLanguages, allCountries, allCurrencies] = await Promise.all([
    unchainedAPI.modules.languages.allLanguages(),
    unchainedAPI.modules.countries.allCountries(),
    unchainedAPI.modules.currencies.allCurrencies(),
  ]);
  const languages = allLanguages.filter(({ isActive }) => isActive);
  const countries = allCountries.filter(({ isActive }) => isActive);
  const currencies = allCurrencies.filter(({ isActive }) => isActive);

  const locale = resolveBestSupported(getHeader('accept-language'), getHeader('x-shop-country'), {
    countries,
    languages,
  });

  const defaultCurrencyCode = countries.find(
    (country) => country.isoCode.toUpperCase() === locale?.region?.toUpperCase(),
  )?.defaultCurrencyCode;

  const currencyCode = resolveBestCurrency(defaultCurrencyCode || null, currencies);

  logger.debug(`Locale Context: Resolved ${locale?.baseName} ${currencyCode}`);

  return {
    locale,
    countryCode: locale.region as string,
    currencyCode,
  };
};
