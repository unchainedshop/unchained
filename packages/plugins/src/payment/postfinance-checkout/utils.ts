import { majorUnits, type OrderTotal } from '../order-total.ts';
import { type Transaction, TransactionState } from './api-types.ts';

const roundToDecimals = (number, decimals) => {
  const num = Math.pow(10, decimals);
  return Math.round(number * num) / num;
};

export const transactionIsPaid = async (
  transaction: Transaction,
  expectedCurrency: string,
  expectedAmount: number,
  decimals: number,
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

export const orderIsPaid = async (total: OrderTotal, transaction: Transaction): Promise<boolean> =>
  transactionIsPaid(transaction, total.currencyCode, majorUnits(total), total.decimals);
