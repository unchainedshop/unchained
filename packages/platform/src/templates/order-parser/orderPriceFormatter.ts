import type { UnchainedCore } from '@unchainedshop/core';
import type { Order } from '@unchainedshop/core-orders';
import { ch, currencyDecimals } from '@unchainedshop/utils';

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
  const { format = (price) => ch.priceToString({ ...price, locale: params?.locale }) } = params || {};
  const currency = await modules.currencies.findCurrency({ isoCode: order.currencyCode });
  const decimals = currencyDecimals(currency?.decimals);
  return (price: { amount: number; currencyCode: string }) => format({ ...price, decimals });
};
