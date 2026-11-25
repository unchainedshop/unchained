import { type IWorkerAdapter, WorkerAdapter, WorkerDirector, schedule } from '@unchainedshop/core';
import { WorkStatus } from '@unchainedshop/core-worker';
import { SortDirection } from '@unchainedshop/utils';

const everyTenMinutes = schedule.parse.cron('*/10 * * * *');

const CLOCK_SKEW_TOLERANCE_MS = 60_000;

export const InvalidateFilterCacheWorker: IWorkerAdapter<void, { rebuilt: boolean }> = {
  ...WorkerAdapter,

  key: 'shop.unchained.worker-plugin.invalidate-filter-cache',
  label: 'Rebuild the product ids of all filters when products changed since the last run',
  version: '1.0.0',
  type: 'INVALIDATE_FILTER_CACHE',

  doWork: async (_, { modules, services }) => {
    const [lastRun] = await modules.worker.findWorkQueue({
      types: [InvalidateFilterCacheWorker.type],
      status: [WorkStatus.SUCCESS],
      sort: [{ key: 'started', value: SortDirection.DESC }],
      limit: 1,
    });
    const since = lastRun?.started && new Date(lastRun.started.getTime() - CLOCK_SKEW_TOLERANCE_MS);
    if (since && !(await modules.products.changedSince(since))) {
      return { success: true, result: { rebuilt: false } };
    }
    await services.filters.invalidateFilterCache();
    return { success: true, result: { rebuilt: true } };
  },
};

export default InvalidateFilterCacheWorker;

export const configureInvalidateFilterCacheAutoscheduling = () => {
  WorkerDirector.configureAutoscheduling({
    type: InvalidateFilterCacheWorker.type,
    schedule: everyTenMinutes,
    retries: 0,
  });
};
