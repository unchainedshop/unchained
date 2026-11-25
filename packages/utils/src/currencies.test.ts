import { describe, it } from 'node:test';
import assert from 'node:assert';
import { currencyDecimals, formatAmount, isoCurrencyDecimals, scaleAmount } from './currencies.ts';

const NBSP = '\u00a0';

describe('currencies', () => {
  it('currencyDecimals defaults to 2 and stores at most 9', () => {
    assert.deepStrictEqual(
      [undefined, null, 0, 1, 2, 3, 8, 9, 18].map((decimals) => currencyDecimals(decimals)),
      [2, 2, 0, 1, 2, 3, 8, 9, 9],
    );
  });

  it('isoCurrencyDecimals returns the ISO 4217 minor unit and nothing for other codes', () => {
    assert.deepStrictEqual(
      ['JPY', 'krw', 'CHF', 'HUF', 'IDR', 'KWD', 'BTC', 'MATIC'].map((code) =>
        isoCurrencyDecimals(code),
      ),
      [0, 0, 2, 2, 2, 3, undefined, undefined],
    );
  });

  it('scaleAmount converts between precisions and rounds to whole units of the target', () => {
    assert.deepStrictEqual(
      [
        scaleAmount(5900, 0, 2),
        scaleAmount(590000, 2, 0),
        scaleAmount(589950, 2, 0),
        scaleAmount(12345, 3, 3),
        scaleAmount(1234.4, 2, 2),
        scaleAmount(12345, 3, 2),
      ],
      [590000, 5900, 5900, 12345, 1234, 1235],
    );
  });
});

describe('formatAmount', () => {
  it('shows the decimals of the currency', () => {
    assert.deepStrictEqual(
      [
        { amount: 5900, currencyCode: 'JPY', decimals: 0 },
        { amount: 12345, currencyCode: 'KWD', decimals: 3 },
        { amount: 150000, currencyCode: 'BTC', decimals: 8 },
        { amount: 1000000000, currencyCode: 'MATIC', decimals: 9 },
      ].map((price) => formatAmount({ ...price, locale: 'en-US' })),
      [`¥5,900`, `KWD${NBSP}12.345`, `BTC${NBSP}0.00150000`, 'MATIC 1.000000000'],
    );
  });

  it('formats for the locale and can show the currency code', () => {
    assert.strictEqual(
      formatAmount({
        amount: 123456,
        currencyCode: 'CHF',
        decimals: 2,
        locale: new Intl.Locale('de-CH'),
        currencyDisplay: 'code',
      }),
      `CHF${NBSP}1'234.56`,
    );
  });
});
