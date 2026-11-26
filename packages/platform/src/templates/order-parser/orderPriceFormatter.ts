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
  params: { locale: Intl.Locale; format?: PriceFormatter; decimals?: number } | undefined,
  { modules }: UnchainedCore,
) => {
  const { format = (price) => formatAmount({ ...price, locale: params?.locale }) } = params || {};
  const decimals =
    params?.decimals ??
    currencyDecimals((await modules.currencies.findCurrency({ isoCode: order.currencyCode }))?.decimals);
  return (price: { amount: number; currencyCode: string }) => format({ ...price, decimals });
};
