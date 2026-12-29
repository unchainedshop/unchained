import { WorkerAdapter, WorkerDirector, schedule, type IWorkerAdapter } from '@unchainedshop/core';
import type { TicketingAPI } from './index.ts';

export const REFRESH_WALLET_PASSES_WORK_TYPE = 'REFRESH_WALLET_PASSES';

/**
 * Refreshes the saved passes of the ticket in its input, else those of redeemed, cancelled and
 * given-away tickets.
 */
export const RefreshWalletPassesWorker: IWorkerAdapter<{ tokenId?: string }, void> = {
  ...WorkerAdapter,

  key: 'shop.unchained.worker.refresh-wallet-passes',
  label: 'Refresh saved wallet passes',
  version: '1.0.0',
  type: REFRESH_WALLET_PASSES_WORK_TYPE,

  doWork: async ({ tokenId } = {}, unchainedAPI) => {
    try {
      await (unchainedAPI as TicketingAPI).services.ticketing.refreshWalletPasses(
        { tokenId },
        unchainedAPI,
      );
      return { success: true };
    } catch (err) {
      return { success: false, error: { name: err.name, message: err.message, stack: err.stack } };
    }
  },
};

/** Picks up the passes of tickets invalidated or given away outside of ticketing every 10 minutes. */
export const configureWalletPassRefreshAutoscheduling = () =>
  WorkerDirector.configureAutoscheduling({
    type: REFRESH_WALLET_PASSES_WORK_TYPE,
    schedule: schedule.parse.cron('*/10 * * * *'),
    retries: 0,
  });
