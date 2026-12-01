import type { OrderTotal } from '../order-total.ts';
import { type Transaction, TransactionState } from './api-types.ts';

export const orderIsPaid = (
  { currencyCode, amount, decimals }: OrderTotal,
  transaction: Transaction,
) => {
  const paid =
    transaction.state === TransactionState.FULFILL || transaction.state === TransactionState.COMPLETED
      ? transaction.completedAmount
      : transaction.state === TransactionState.AUTHORIZED && transaction.authorizationAmount;
  return (
    typeof paid === 'number' &&
    transaction.currency === currencyCode &&
    Math.round(paid * 10 ** decimals) === amount
  );
};
