import { OrderPricingSheet, type UnchainedCore } from '@unchainedshop/core';
import type { Order } from '@unchainedshop/core-orders';
import { currencyDecimals, isoCurrencyDecimals, scaleAmount } from '@unchainedshop/utils';

export interface OrderTotal {
  currencyCode: string;
  amount: number;
  decimals: number;
}

export const orderTotal = async (
  order: Order,
  modules: UnchainedCore['modules'],
): Promise<OrderTotal> => {
  const { currencyCode, amount } = OrderPricingSheet({
    calculation: order.calculation,
    currencyCode: order.currencyCode,
  }).total({ useNetPrice: false });
  const currency = await modules.currencies.findCurrency({ isoCode: currencyCode });
  return { currencyCode, amount, decimals: currencyDecimals(currency?.decimals) };
};

export const isoMinorUnits = ({ currencyCode, amount, decimals }: OrderTotal) =>
  scaleAmount(amount, decimals, isoCurrencyDecimals(currencyCode) ?? decimals);

export const majorUnits = ({ amount, decimals }: OrderTotal) => amount / 10 ** decimals;
