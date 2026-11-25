import type { UnchainedCore } from '@unchainedshop/core';
import type { Order } from '@unchainedshop/core-orders';
import { currencyDecimals, formatAmount } from '@unchainedshop/utils';

export type PriceFormatter = (price: {
  amount: number;
  currencyCode: string;
  decimals: number;
}) => string;

export const orderPriceFormatter = async (
  order: Order,
  params: { locale: Intl.Locale; format?: PriceFormatter } | undefined,
  { modules }: UnchainedCore,
) => {
  const {
    format = (price) => formatAmount({ ...price, locale: params?.locale, currencyDisplay: 'code' }),
  } = params || {};
  const currency = await modules.currencies.findCurrency({ isoCode: order.currencyCode });
  const decimals = currencyDecimals(currency?.decimals);
  return (price: { amount: number; currencyCode: string }) => format({ ...price, decimals });
};
