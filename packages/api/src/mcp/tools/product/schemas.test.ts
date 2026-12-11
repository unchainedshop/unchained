import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { actionValidators } from './schemas.ts';

const price = { amount: 100, currencyCode: 'CHF', countryCode: 'CH' };

const validates = (pricing: Record<string, unknown>[]) => [
  actionValidators.CREATE.safeParse({ product: { type: 'SIMPLE_PRODUCT', commerce: { pricing } } })
    .success,
  actionValidators.UPDATE.safeParse({ productId: 'product', product: { commerce: { pricing } } })
    .success,
];

describe('MCP product commerce', () => {
  it('requires isTaxable and reads a missing isNetPrice as gross', () => {
    assert.deepEqual(validates([{ ...price, isNetPrice: false }]), [false, false]);
    assert.deepEqual(validates([{ ...price, isTaxable: true }]), [true, true]);
    const { product } = actionValidators.CREATE.parse({
      product: { type: 'SIMPLE_PRODUCT', commerce: { pricing: [{ ...price, isTaxable: true }] } },
    });
    assert.equal(product.commerce?.pricing[0].isNetPrice, false);
  });
});
