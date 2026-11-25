import { OrderPricingSheet } from '@unchainedshop/core';
import type { Order } from '@unchainedshop/core-orders';
import { type Transaction, TransactionState } from './api-types.ts';

const roundToDecimals = (number, decimals) => {
  const num = Math.pow(10, decimals);
  return Math.round(number * num) / num;
};

export const transactionIsPaid = async (
  transaction: Transaction,
  expectedCurrency: string,
  expectedAmount: number,
  decimals = 2,
): Promise<boolean> => {
  if (transaction.state === TransactionState.FULFILL) {
    return (
      transaction.completedAmount !== undefined &&
      roundToDecimals(transaction.completedAmount, decimals) ===
        roundToDecimals(expectedAmount, decimals) &&
      transaction.currency === expectedCurrency
    );
  }
  if (transaction.state === TransactionState.AUTHORIZED) {
    return (
      transaction.authorizationAmount !== undefined &&
      roundToDecimals(transaction.authorizationAmount, decimals) ===
        roundToDecimals(expectedAmount, decimals) &&
      transaction.currency === expectedCurrency
    );
  }
  return false;
};

export const orderIsPaid = async (
  order: Order,
  transaction: Transaction,
  decimals = 2,
): Promise<boolean> => {
  const pricing = OrderPricingSheet({
    calculation: order.calculation,
    currencyCode: order.currencyCode,
  });
  const totalAmount = pricing.total({ useNetPrice: false }).amount / 10 ** decimals;
  return transactionIsPaid(transaction, order.currencyCode, totalAmount, decimals);
};
