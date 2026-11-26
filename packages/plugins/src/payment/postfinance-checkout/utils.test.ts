import { describe, it } from 'node:test';
import assert from 'node:assert';
import { orderIsPaid } from './utils.ts';
import { type Transaction, TransactionState } from './api-types.ts';

const transaction = (fields: Partial<Transaction>) =>
  ({ currency: 'CHF', state: TransactionState.FULFILL, ...fields }) as Transaction;

describe('PostFinance Checkout orderIsPaid', () => {
  const total = { currencyCode: 'CHF', amount: 30000, decimals: 2 };

  it('accepts a completed or authorized transaction of the order total', () => {
    assert.strictEqual(orderIsPaid(total, transaction({ completedAmount: 300 })), true);
    assert.strictEqual(
      orderIsPaid(total, transaction({ state: TransactionState.AUTHORIZED, authorizationAmount: 300 })),
      true,
    );
  });

  it('refuses a lower amount, another currency or an open transaction', () => {
    assert.strictEqual(orderIsPaid(total, transaction({ completedAmount: 200 })), false);
    assert.strictEqual(
      orderIsPaid(total, transaction({ completedAmount: 300, currency: 'EUR' })),
      false,
    );
    assert.strictEqual(
      orderIsPaid(total, transaction({ state: TransactionState.PENDING, completedAmount: 300 })),
      false,
    );
  });

  it('compares in the decimals of the currency', () => {
    const yen = { currencyCode: 'JPY', amount: 5900, decimals: 0 };
    assert.strictEqual(orderIsPaid(yen, transaction({ currency: 'JPY', completedAmount: 5900 })), true);
    const dinar = { currencyCode: 'KWD', amount: 12345, decimals: 3 };
    assert.strictEqual(
      orderIsPaid(dinar, transaction({ currency: 'KWD', completedAmount: 12.345 })),
      true,
    );
  });
});
