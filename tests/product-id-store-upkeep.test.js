import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FilterDirector, WorkerDirector } from '@unchainedshop/core';
import { assortmentsSettings } from '@unchainedshop/core-assortments';
import { filtersSettings } from '@unchainedshop/core-filters';

const setMemberships = (filterId, productIds, productIdMap) =>
  filtersSettings.productIds.set(filterId, [productIds, productIdMap]);
import { setupDatabase } from './helpers.js';
import { getTestPlatform } from './setup.js';
import { SimpleAssortment } from './seeds/assortments.js';
import { SimpleProduct } from './seeds/products.js';

const runWorker = async () => {
  const { result } = await WorkerDirector.doWork(
    { _id: 'product-id-caches-run', type: 'INVALIDATE_PRODUCT_ID_CACHES' },
    getTestPlatform().unchainedAPI,
  );
  return result;
};

test('the worker rebuilds a cache only when its sources changed around or after its last run', async (t) => {
  const [db] = await setupDatabase();
  const { unchainedAPI } = getTestPlatform();
  const rebuildFilters = t.mock.method(
    unchainedAPI.services.filters,
    'invalidateFilterCache',
    async () => undefined,
  );
  const rebuildAssortments = t.mock.method(
    unchainedAPI.modules.assortments,
    'invalidateCache',
    async () => undefined,
  );

  assert.deepEqual(await runWorker(), { rebuiltFilters: true, rebuiltAssortments: true });

  const lastRunStarted = new Date(Date.now() + 30_000);
  await db.collection('work_queue').insertOne({
    _id: 'last-product-id-caches-run',
    type: 'INVALIDATE_PRODUCT_ID_CACHES',
    created: lastRunStarted,
    scheduled: lastRunStarted,
    started: lastRunStarted,
    finished: lastRunStarted,
    success: true,
    retries: 0,
    priority: 0,
  });
  assert.deepEqual(await runWorker(), { rebuiltFilters: false, rebuiltAssortments: false });

  await unchainedAPI.modules.products.update(SimpleProduct._id, { tags: ['changed'] });
  assert.deepEqual(await runWorker(), { rebuiltFilters: true, rebuiltAssortments: false });

  await unchainedAPI.modules.assortments.products.create(
    { assortmentId: SimpleAssortment[1]._id, productId: SimpleProduct._id },
    { skipInvalidation: true },
  );
  assert.deepEqual(await runWorker(), { rebuiltFilters: true, rebuiltAssortments: true });
  assert.equal(rebuildFilters.mock.callCount(), 3);
  assert.equal(rebuildAssortments.mock.callCount(), 2);
});

test('deleting an assortment removes its stored product ids', async () => {
  await setupDatabase();
  const { modules } = getTestPlatform().unchainedAPI;
  const assortment = await modules.assortments.findAssortment({ assortmentId: SimpleAssortment[0]._id });

  await modules.assortments.findProductIds({ assortment });
  assert.ok(await assortmentsSettings.productIds.get(assortment._id));

  await modules.assortments.delete(assortment._id);
  assert.equal(await assortmentsSettings.productIds.get(assortment._id), undefined);
});

test('warming builds only the missing product ids of filters and assortments', async (t) => {
  const [db] = await setupDatabase();
  const { unchainedAPI } = getTestPlatform();
  await db.collection('filters').insertOne({
    _id: 'warmed-filter',
    key: 'warehousing.sku',
    type: 'MULTI_CHOICE',
    options: ['SKU'],
    isActive: true,
    created: new Date(0),
  });
  const filterIds = await db.collection('filters').distinct('_id');
  for (const filterId of filterIds) await setMemberships(filterId, ['kept'], {});
  await filtersSettings.productIds.delete('warmed-filter');
  const assortmentIds = await db.collection('assortments').distinct('_id');
  for (const assortmentId of assortmentIds) {
    await assortmentsSettings.productIds.set(assortmentId, ['kept']);
  }
  await assortmentsSettings.productIds.delete(SimpleAssortment[0]._id);
  const build = t.mock.method(FilterDirector, 'buildProductIdMap');

  await unchainedAPI.services.filters.warmFilterCache();
  await unchainedAPI.modules.assortments.warmCache();

  assert.deepEqual(
    build.mock.calls.map(({ arguments: [filter] }) => filter._id),
    ['warmed-filter'],
  );
  const [, { SKU }] = await filtersSettings.productIds.get('warmed-filter');
  assert.ok(SKU.includes(SimpleProduct._id));
  for (const filterId of filterIds.filter((filterId) => filterId !== 'warmed-filter')) {
    assert.deepEqual((await filtersSettings.productIds.get(filterId))[0], ['kept']);
  }
  for (const assortmentId of assortmentIds.filter((id) => id !== SimpleAssortment[0]._id)) {
    assert.deepEqual(await assortmentsSettings.productIds.get(assortmentId), ['kept']);
  }
  const built = await assortmentsSettings.productIds.get(SimpleAssortment[0]._id);
  assert.ok(built && !built.includes('kept'));
});

test('every caller gets its own array of the product ids of an assortment', async () => {
  await setupDatabase();
  const { modules } = getTestPlatform().unchainedAPI;
  const assortment = await modules.assortments.findAssortment({
    assortmentId: SimpleAssortment[0]._id,
  });
  const [first, second] = await Promise.all([
    modules.assortments.findProductIds({ assortment }),
    modules.assortments.findProductIds({ assortment }),
  ]);
  const productIds = [...first];
  assert.ok(productIds.length > 0);

  first.splice(0);
  assert.deepEqual(second, productIds);
});
