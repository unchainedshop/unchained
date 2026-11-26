import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stored } from '@unchainedshop/cache';
import { filtersSettings } from '@unchainedshop/core-filters';

const setMemberships = (filterId, productIds, productIdMap) =>
  filtersSettings.productIds.set(filterId, [productIds, productIdMap]);
import { FilterDirector } from '@unchainedshop/core';
import { createLoggedInGraphqlFetch, setupDatabase } from './helpers.js';
import { SimpleProduct } from './seeds/products.js';

// A store with the production TTL, which keeps every read filter in the process for the rest of
// the search. Outside production nothing is kept between reads.
const productionStore = async (t) => {
  const { productIds } = filtersSettings;
  t.after(() => {
    filtersSettings.productIds = productIds;
  });
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    filtersSettings.productIds = stored('filter-product-ids');
  } finally {
    process.env.NODE_ENV = nodeEnv;
  }
};

const searchQuery = `query Search($picks: [FilterQueryInput!], $facets: Boolean!) {
  searchProducts(queryString: "product", filterQuery: $picks) {
    products { _id }
    filters @include(if: $facets) {
      definition { _id } filteredProductsCount isSelected
      options { definition { value } filteredProductsCount isSelected }
    }
  }
}`;

test('the store tells missing and empty memberships apart', async () => {
  await setupDatabase();
  await setMemberships('empty', [], {});
  await setMemberships('legacy', [], Object.fromEntries([['__proto__', ['p2', 'p1']]]));

  assert.equal(await filtersSettings.productIds.get('missing'), undefined);
  assert.deepEqual(await filtersSettings.productIds.get('empty'), [[], {}]);
  assert.deepEqual(await filtersSettings.productIds.get('legacy'), [
    [],
    { ['__proto__']: ['p2', 'p1'] },
  ]);
});

test('a search answers from the stored memberships of all its filters', async (t) => {
  const [db] = await setupDatabase();
  await productionStore(t);
  const ids = Array.from({ length: 97 }, (_, i) => `facet-${i}`);
  const products = [SimpleProduct._id];
  await db.collection('filters').insertMany(
    ids.map((_id) => ({
      _id,
      key: _id,
      type: 'MULTI_CHOICE',
      options: ['yes'],
      isActive: true,
      created: new Date(0),
    })),
  );
  for (const filterId of ids) {
    await setMemberships(filterId, products, { yes: products });
  }
  const graphql = createLoggedInGraphqlFetch();
  const search = async (selected, facets = true) => {
    const { data, errors } = await graphql({
      query: searchQuery,
      variables: { picks: selected.map((key) => ({ key, value: 'yes' })), facets },
    });
    assert.equal(errors, undefined);
    return data.searchProducts;
  };

  const first = await search([]);
  assert.equal(first.filters.length, 97);
  assert.ok(first.products.some(({ _id }) => _id === SimpleProduct._id));
  for (const facet of first.filters) {
    assert.equal(facet.filteredProductsCount, 1);
    assert.deepEqual(facet.options, [
      { definition: { value: 'yes' }, filteredProductsCount: 1, isSelected: false },
    ]);
  }

  const picked = ids.slice(0, 2);
  const second = await search(picked);
  assert.deepEqual(second.products, [{ _id: SimpleProduct._id }]);
  assert.deepEqual(
    new Set(second.filters.filter((f) => f.isSelected).map((f) => f.definition._id)),
    new Set(picked),
  );

  // A write drops the copy kept in the process, so the next search sees it at once.
  await setMemberships(ids[0], [], {});
  const afterWrite = await search([]);
  const changed = afterWrite.filters.find((f) => f.definition._id === ids[0]);
  assert.equal(changed.filteredProductsCount, 0);
  assert.deepEqual(changed.options, []);
});

test('a search builds the memberships it does not find once and stores them', async (t) => {
  const [db] = await setupDatabase();
  await db.collection('filters').insertOne({
    _id: 'built-on-read',
    key: 'warehousing.sku',
    type: 'MULTI_CHOICE',
    options: ['SKU'],
    isActive: true,
    created: new Date(0),
  });
  const build = t.mock.method(FilterDirector, 'buildProductIdMap');
  const graphql = createLoggedInGraphqlFetch();
  const search = async () => {
    const { data, errors } = await graphql({
      query: searchQuery,
      variables: { picks: [{ key: 'warehousing.sku', value: 'SKU' }], facets: false },
    });
    assert.equal(errors, undefined);
    return data.searchProducts.products.map(({ _id }) => _id);
  };

  const results = await Promise.all([search(), search(), search()]);
  for (const productIds of results) assert.ok(productIds.includes(SimpleProduct._id));
  assert.equal(build.mock.callCount(), 1);

  const [, { SKU: stored }] = await filtersSettings.productIds.get('built-on-read');
  assert.ok(stored.includes(SimpleProduct._id));
  await search();
  assert.equal(build.mock.callCount(), 1);
});
