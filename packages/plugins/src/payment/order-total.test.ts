import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isoMinorUnits, orderTotal } from './order-total.ts';

describe('order total', () => {
  it('comes with the precision of its currency, 2 when unset', async () => {
    const order = { currencyCode: 'JPY', calculation: [{ category: 'ITEMS', amount: 5900 }] } as any;
    const modules = (decimals?: number) =>
      ({ currencies: { findCurrency: async () => ({ isoCode: 'JPY', decimals }) } }) as any;
    assert.deepEqual(await orderTotal(order, modules(0)), {
      currencyCode: 'JPY',
      amount: 5900,
      decimals: 0,
    });
    assert.equal((await orderTotal(order, modules())).decimals, 2);
  });

  it('converts to the ISO 4217 minor unit, and keeps codes that are not ISO', () => {
    assert.deepEqual(
      [
        { currencyCode: 'CHF', amount: 5900.4, decimals: 2 },
        { currencyCode: 'JPY', amount: 5900, decimals: 0 },
        { currencyCode: 'JPY', amount: 590000, decimals: 2 },
        { currencyCode: 'ISK', amount: 5900, decimals: 0 },
        { currencyCode: 'KWD', amount: 12345, decimals: 3 },
        { currencyCode: 'BTC', amount: 10000000, decimals: 8 },
      ].map(isoMinorUnits),
      [5900, 5900, 5900, 5900, 12345, 10000000],
    );
  });
});
