import { resolveBestSupported, resolveBestCurrency } from '@unchainedshop/utils';
import { cached, createMemoryCache } from '@unchainedshop/cache';
import type { UnchainedCore, UnchainedRequestContext } from '@unchainedshop/core';
import type { UnchainedHTTPServerContext } from './context.ts';
import { createLogger } from '@unchainedshop/logger';
const logger = createLogger('unchained:api');

export type UnchainedLocaleContext = Pick<
  UnchainedRequestContext,
  'countryCode' | 'locale' | 'currencyCode'
>;

const uncachedResolveDefaultContext = async (
  { acceptLang, acceptCountry },
  unchainedAPI: UnchainedCore,
) => {
  const [languages, countries, currencies] = await Promise.all([
    unchainedAPI.modules.languages.findLanguages(
      { includeInactive: false },
      { projection: { isoCode: 1, isActive: 1 } },
    ),
    unchainedAPI.modules.countries.findCountries(
      { includeInactive: false },
      { projection: { isoCode: 1, isActive: 1, defaultCurrencyCode: 1 } },
    ),
    unchainedAPI.modules.currencies.findCurrencies({ includeInactive: false }),
  ]);

  const locale = resolveBestSupported(acceptLang, acceptCountry, { countries, languages });

  const defaultCurrencyCode = countries.find(
    (country) => country.isoCode.toUpperCase() === locale?.region?.toUpperCase(),
  )?.defaultCurrencyCode;

  const currencyCode = resolveBestCurrency(defaultCurrencyCode || null, currencies);

  logger.debug(`Locale Context: Resolved ${locale?.baseName} ${currencyCode}`);

  const newContext: UnchainedLocaleContext = {
    locale,
    countryCode: locale.region as string,
    currencyCode,
  };

  return newContext;
};

export const resolveDefaultContext = cached('locale-context', uncachedResolveDefaultContext, {
  cacheKey: ({ acceptLang, acceptCountry }) => `${acceptLang}-${acceptCountry}`,
  adapter: createMemoryCache(),
});

export const getLocaleContext = async (
  {
    getHeader,
  }: {
    getHeader: UnchainedHTTPServerContext['getHeader'];
  },
  unchainedAPI: UnchainedCore,
): Promise<UnchainedLocaleContext> => {
  return resolveDefaultContext(
    { acceptLang: getHeader('accept-language'), acceptCountry: getHeader('x-shop-country') },
    unchainedAPI,
  );
};
