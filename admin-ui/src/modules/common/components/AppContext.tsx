import React, { createContext, useContext, useEffect, useState } from 'react';
import sharedContext from '../utils/sharedContext';
import { useIntl } from 'react-intl';
import useLanguages from '../../language/hooks/useLanguages';
import useCountries from '../../country/hooks/useCountries';
import useCurrencies from '../../currency/hooks/useCurrencies';
import useShopInfo from '../hooks/useShopInfo';
import useLocalStorage from '../hooks/useLocalStorage';
import useCurrentUser from '../../accounts/hooks/useCurrentUser';
import useAuth from '../../Auth/useAuth';
import {
  ICurrenciesQuery,
  IRoleAction,
  IShopInfoQuery,
} from '../../../gql/types';

const isSupportedLocale = (locale) => {
  try {
    const dtf = new Intl.DateTimeFormat(locale);
    const resolved = dtf.resolvedOptions().locale;
    return resolved.toLowerCase() === locale.toLowerCase();
  } catch (e) {
    return false;
  }
};

type AppContextProps = IShopInfoQuery & {
  selectedLocale: string;
  isSystemReady: boolean;
  setSelectedLocale: (locale: string) => void;
  languageDialectList: { _id: string; isoCode: string }[];
  currencies: ICurrenciesQuery['currencies'];
};

const AppContext = sharedContext(
  'AppContext',
  createContext<AppContextProps | undefined>(undefined),
);
const createLanguageDialectList = (languages, countries) => {
  const result = [];

  languages.forEach(({ _id: languageId, isoCode: baseIsoCode }) => {
    result.push({ _id: languageId, isoCode: baseIsoCode });
    countries.forEach(({ isoCode: countryIsoCode, _id: countryId }) => {
      const dialectIsoCode = [baseIsoCode, countryIsoCode.toUpperCase()].join(
        '-',
      );
      if (isSupportedLocale(dialectIsoCode))
        result.push({
          _id: `${countryId}-${languageId}`,
          isoCode: dialectIsoCode,
        });
    });
  });

  return result;
};

export const AppContextWrapper = ({
  children,
  onlyFull = false,
}: {
  children: React.ReactNode;
  onlyFull?: boolean;
}) => {
  const { currentUser } = useCurrentUser();
  const { hasRole } = useAuth();
  const isAuthenticated = !!currentUser?._id && !currentUser?.isGuest;
  const mayView = (action: IRoleAction) => isAuthenticated && hasRole(action);
  const { languages } = useLanguages({
    skip: !mayView(IRoleAction.ViewLanguages),
  });
  const { locale } = useIntl();
  const [storedLocale, setStoredLocale] = useLocalStorage(
    'selectedLocale',
    null,
  );
  const { shopInfo, loading: shopInfoLoading } = useShopInfo();
  const { countries } = useCountries({
    skip: !mayView(IRoleAction.ViewCountries),
  });
  const { currencies } = useCurrencies({
    limit: 0,
    skip: !mayView(IRoleAction.ViewCurrencies),
  });

  const [selectedLocale, setSelectedLocale] = useState<string>(locale);
  const setSelectedLocaleWrapper = (newLocale: string) => {
    setStoredLocale(newLocale);
    setSelectedLocale(newLocale);
  };

  useEffect(() => {
    if (storedLocale) {
      setSelectedLocale(storedLocale);

      return;
    }
    if (!shopInfoLoading) {
      const baseLanguage = `${shopInfo?.language?.isoCode}-${shopInfo?.country?.isoCode?.toUpperCase()}`;
      setSelectedLocaleWrapper(baseLanguage);
    }
  }, [shopInfo, shopInfoLoading, locale]);

  const languageDialectList = createLanguageDialectList(
    languages,
    countries,
  ).filter((l) => !onlyFull || l.isoCode.includes('-'));
  const isSystemReady =
    shopInfoLoading || (!!shopInfo?.language && !!shopInfo?.country);

  return (
    <AppContext.Provider
      value={{
        selectedLocale,
        setSelectedLocale: setSelectedLocaleWrapper,
        languageDialectList,
        isSystemReady,
        shopInfo,
        currencies,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export default AppContext;
