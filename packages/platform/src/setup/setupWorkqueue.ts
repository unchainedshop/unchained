import {
  EventListenerWorker,
  FailedRescheduler,
  type FailedReschedulerParams,
  IntervalWorker,
  type IntervalWorkerParams,
  type IScheduler,
  type IWorker,
  type UnchainedCore,
} from '@unchainedshop/core';
import { isDefaultCacheAdapter } from '@unchainedshop/cache';
import { runMigrations } from '../migrations/runMigrations.ts';
import type { MigrationRepository } from '@unchainedshop/mongodb';
import { createLogger } from '@unchainedshop/logger';
const logger = createLogger('unchained:worker');

export type WorkQueueQueueManager = IWorker<any> | IScheduler<any>;
export interface SetupWorkqueueOptions extends IntervalWorkerParams, FailedReschedulerParams {
  enabledQueueManagers?: WorkQueueQueueManager[];
  invalidateProviders?: boolean;
  providerInvalidationMaxAgeDays?: number;
  assignCartForUsers?: boolean;
  disableWorker?: boolean;
  skipCacheWarmingOnStartup?: boolean;
}

const {
  UNCHAINED_DISABLE_PROVIDER_INVALIDATION,
  UNCHAINED_DISABLE_WORKER,
  UNCHAINED_ASSIGN_CART_FOR_USERS,
} = process.env;

export const defaultQueueManagers: WorkQueueQueueManager[] = [
  FailedRescheduler,
  EventListenerWorker,
  IntervalWorker,
];

export const queueWorkers: any[] = [];

const warmCache = async (name: string, warm: () => Promise<void>) => {
  try {
    await warm();
    logger.info(`${name} cache warmed`);
  } catch (error) {
    logger.warn(`${name} cache warming failed: ${error.message}`);
  }
};

const reconcileTokenReservations = async ({ services }: UnchainedCore) => {
  try {
    await services.warehousing.reconcileTokenReservations();
    logger.info('Token reservations reconciled');
  } catch (error) {
    logger.warn(`Token reservation reconciliation failed: ${error.message}`);
  }
};

export async function setupWorkqueue({
  unchainedAPI,
  migrationRepository,
  ...workQueueOptions
}: {
  unchainedAPI: UnchainedCore;
  migrationRepository: MigrationRepository<UnchainedCore>;
} & SetupWorkqueueOptions) {
  if (workQueueOptions.disableWorker || UNCHAINED_DISABLE_WORKER) {
    if (isDefaultCacheAdapter())
      logger.warn('Without the worker, in-memory filter and assortment product ids go stale: use Redis');
    return;
  }

  // Only worker-enabled instances migrate. A failure stops the migration sequence,
  // but must not prevent queue managers or the platform from starting.
  try {
    await runMigrations({ migrationRepository, unchainedAPI });
  } catch (error) {
    logger.error('Migration failed; continuing startup', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  reconcileTokenReservations(unchainedAPI);

  // Start queue managers
  (workQueueOptions?.enabledQueueManagers || defaultQueueManagers).forEach((f) => {
    const handler = f.actions(workQueueOptions, unchainedAPI);
    queueWorkers.push(handler);
    handler.start();
  });

  // Cart recalculation runs through the INVALIDATE_CARTS worker (also autoscheduled
  // monthly on the 1st at 00:00) instead of blocking boot. In the cases that used to
  // recalculate inline on startup, enqueue an immediate, non-blocking work item so the
  // queue drains it one cart at a time rather than spiking Mongo on a cold pool.
  if (workQueueOptions.invalidateProviders ?? !UNCHAINED_DISABLE_PROVIDER_INVALIDATION) {
    await unchainedAPI.modules.worker.addWorkIfNotExists(
      {
        type: 'INVALIDATE_CARTS',
        input:
          workQueueOptions.providerInvalidationMaxAgeDays !== undefined
            ? { maxAgeDays: workQueueOptions.providerInvalidationMaxAgeDays }
            : {},
        // Eventual recalculation: don't retry, the monthly schedule picks up any misses.
        retries: 0,
      },
      // Only dedup against a previously-enqueued *immediate* sweep. The autoscheduler
      // keeps a NEW, autoscheduled item permanently parked for the next monthly run, so a
      // `() => true` predicate would always match it and suppress the boot sweep entirely.
      (work) => !work.autoscheduled,
    );
  }

  // Ensure users have carts
  if (workQueueOptions.assignCartForUsers ?? Boolean(UNCHAINED_ASSIGN_CART_FOR_USERS)) {
    const users = await unchainedAPI.modules.users.findUsers({});

    await Promise.all(
      users.map((user) => {
        const locale = unchainedAPI.modules.users.userLocale(user);
        if (!locale.region) return null;
        return unchainedAPI.services.orders.nextUserCart({
          user,
          countryCode: locale.region,
        });
      }),
    );
  }

  if (!workQueueOptions?.skipCacheWarmingOnStartup) {
    warmCache('Filter', () => unchainedAPI.services.filters.warmFilterCache());
    warmCache('Assortment', () => unchainedAPI.modules.assortments.warmCache());
  }
}

export function stopWorkqueue() {
  queueWorkers.forEach((worker) => {
    worker?.stop();
  });
  queueWorkers.length = 0;
}
