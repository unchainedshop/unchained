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
  it('requires the tax flags of every price', () => {
    assert.deepEqual(validates([{ ...price, isNetPrice: false }]), [false, false]);
    assert.deepEqual(validates([{ ...price, isTaxable: true }]), [false, false]);
    assert.deepEqual(validates([{ ...price, isTaxable: true, isNetPrice: false }]), [true, true]);
  });
});
