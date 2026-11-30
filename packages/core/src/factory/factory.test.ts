import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { pluginRegistry } from '../plugins/PluginRegistry.ts';
import { QuotationAdapter } from '../directors/QuotationAdapter.ts';
import { EnrollmentAdapter } from '../directors/EnrollmentAdapter.ts';
import registerQuotation from './registerQuotation.ts';
import registerEnrollment from './registerEnrollment.ts';
import registerVirtualWarehousing from './registerVirtualWarehousing.ts';
import type { IWarehousingAdapter } from '../directors/WarehousingAdapter.ts';
import { type Product, ProductType } from '@unchainedshop/core-products';

describe('factory orderIndex', () => {
  afterEach(() => {
    pluginRegistry.clear();
  });

  it('registerQuotation places the adapter by orderIndex', () => {
    registerQuotation({ adapterId: 'late' });
    registerQuotation({ adapterId: 'early', orderIndex: -100 });
    const keys = pluginRegistry.getAdapters(QuotationAdapter.adapterType!).map(({ key }) => key);
    assert.deepEqual(keys, ['shop.unchained.quotation.early', 'shop.unchained.quotation.late']);
  });

  it('registerEnrollment places the adapter by orderIndex', () => {
    registerEnrollment({ adapterId: 'late', configurationForOrder: async () => null });
    registerEnrollment({
      adapterId: 'early',
      orderIndex: -100,
      configurationForOrder: async () => null,
    });
    const keys = pluginRegistry.getAdapters(EnrollmentAdapter.adapterType!).map(({ key }) => key);
    assert.deepEqual(keys, ['shop.unchained.enrollment.early', 'shop.unchained.enrollment.late']);
  });
});

describe('registerVirtualWarehousing', () => {
  afterEach(() => {
    pluginRegistry.clear();
  });

  it('is active for tokenized products only', () => {
    const [adapter] = registerVirtualWarehousing({ adapterId: 'tokens', tokenize: async () => [] })
      .adapters as IWarehousingAdapter[];
    const isActiveFor = (type: ProductType) =>
      adapter.actions([], { product: { type } as Product }).isActive();
    assert.equal(isActiveFor(ProductType.TOKENIZED_PRODUCT), true);
    assert.equal(isActiveFor(ProductType.SIMPLE_PRODUCT), false);
  });
});
