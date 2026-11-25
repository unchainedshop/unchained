import { type IWorkerAdapter, WorkerAdapter, WorkerDirector, schedule } from '@unchainedshop/core';
import { WorkStatus } from '@unchainedshop/core-worker';
import { SortDirection } from '@unchainedshop/utils';

const everyTenMinutes = schedule.parse.cron('*/10 * * * *');

const CLOCK_SKEW_TOLERANCE_MS = 60_000;

export const InvalidateProductIdCachesWorker: IWorkerAdapter<
  void,
  { rebuiltFilters: boolean; rebuiltAssortments: boolean }
> = {
  ...WorkerAdapter,

  key: 'shop.unchained.worker-plugin.invalidate-product-id-caches',
  label: 'Rebuild the product ids of filters and assortments whose sources changed since the last run',
  version: '1.0.0',
  type: 'INVALIDATE_PRODUCT_ID_CACHES',

  doWork: async (_, { modules, services }) => {
    const [lastRun] = await modules.worker.findWorkQueue({
      types: [InvalidateProductIdCachesWorker.type],
      status: [WorkStatus.SUCCESS],
      sort: [{ key: 'started', value: SortDirection.DESC }],
      limit: 1,
    });
    const since = lastRun?.started && new Date(lastRun.started.getTime() - CLOCK_SKEW_TOLERANCE_MS);

    const rebuiltFilters =
      !since ||
      (await modules.products.changedSince(since)) ||
      (await modules.filters.changedSince(since));
    const rebuiltAssortments = !since || (await modules.assortments.changedSince(since));

    if (rebuiltFilters) await services.filters.invalidateFilterCache();
    if (rebuiltAssortments) {
      await modules.assortments.invalidateCache({}, { skipUpstreamTraversal: true });
    }
    return { success: true, result: { rebuiltFilters, rebuiltAssortments } };
  },
};

export default InvalidateProductIdCachesWorker;

export const configureInvalidateProductIdCachesAutoscheduling = () => {
  WorkerDirector.configureAutoscheduling({
    type: InvalidateProductIdCachesWorker.type,
    schedule: everyTenMinutes,
    retries: 0,
  });
};
