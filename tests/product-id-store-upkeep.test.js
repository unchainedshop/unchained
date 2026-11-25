import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FilterDirector, WorkerDirector } from '@unchainedshop/core';
import { assortmentsSettings } from '@unchainedshop/core-assortments';
import { filtersSettings } from '@unchainedshop/core-filters';
import { setupDatabase } from './helpers.js';
import { getTestPlatform } from './setup.js';
import { SimpleAssortment } from './seeds/assortments.js';
import { SimpleProduct } from './seeds/products.js';

const runFilterWorker = async () => {
  const { result } = await WorkerDirector.doWork(
    { _id: 'filter-worker-run', type: 'INVALIDATE_FILTER_CACHE' },
    getTestPlatform().unchainedAPI,
  );
  return result.rebuilt;
};

test('the filter worker rebuilds only when products changed around or after its last run', async (t) => {
  const [db] = await setupDatabase();
  const { unchainedAPI } = getTestPlatform();
  const rebuild = t.mock.method(
    unchainedAPI.services.filters,
    'invalidateFilterCache',
    async () => undefined,
  );

  assert.equal(await runFilterWorker(), true);

  const lastRunStarted = new Date(Date.now() + 30_000);
  await db.collection('work_queue').insertOne({
    _id: 'last-filter-worker-run',
    type: 'INVALIDATE_FILTER_CACHE',
    created: lastRunStarted,
    scheduled: lastRunStarted,
    started: lastRunStarted,
    finished: lastRunStarted,
    success: true,
    retries: 0,
    priority: 0,
  });
  assert.equal(await runFilterWorker(), false);

  await unchainedAPI.modules.products.update(SimpleProduct._id, { tags: ['changed'] });
  assert.equal(await runFilterWorker(), true);
  assert.equal(rebuild.mock.callCount(), 2);
});

test('deleting an assortment removes its stored product ids', async () => {
  await setupDatabase();
  const { modules } = getTestPlatform().unchainedAPI;
  const assortment = await modules.assortments.findAssortment({ assortmentId: SimpleAssortment[0]._id });

  await modules.assortments.findProductIds({ assortment });
  assert.ok(await assortmentsSettings.getCachedProductIds(assortment._id));

  await modules.assortments.delete(assortment._id);
  assert.equal(await assortmentsSettings.getCachedProductIds(assortment._id), undefined);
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
  for (const filterId of filterIds) await filtersSettings.setCachedProductIds(filterId, ['kept'], {});
  await filtersSettings.purgeCachedProductIds('warmed-filter');
  const assortmentIds = await db.collection('assortments').distinct('_id');
  for (const assortmentId of assortmentIds) {
    await assortmentsSettings.setCachedProductIds(assortmentId, ['kept']);
  }
  await assortmentsSettings.purgeCachedProductIds(SimpleAssortment[0]._id);
  const build = t.mock.method(FilterDirector, 'buildProductIdMap');

  await unchainedAPI.services.filters.warmFilterCache();
  await unchainedAPI.modules.assortments.warmCache();

  assert.deepEqual(
    build.mock.calls.map(({ arguments: [filter] }) => filter._id),
    ['warmed-filter'],
  );
  const [, { SKU }] = await filtersSettings.getCachedProductIds('warmed-filter');
  assert.ok(SKU.includes(SimpleProduct._id));
  for (const filterId of filterIds.filter((filterId) => filterId !== 'warmed-filter')) {
    assert.deepEqual((await filtersSettings.getCachedProductIds(filterId))[0], ['kept']);
  }
  for (const assortmentId of assortmentIds.filter((id) => id !== SimpleAssortment[0]._id)) {
    assert.deepEqual(await assortmentsSettings.getCachedProductIds(assortmentId), ['kept']);
  }
  const built = await assortmentsSettings.getCachedProductIds(SimpleAssortment[0]._id);
  assert.ok(built && !built.includes('kept'));
});
