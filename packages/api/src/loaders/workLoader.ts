import type { UnchainedCore } from '@unchainedshop/core';
import { type Work, WorkStatus } from '@unchainedshop/core-worker';
import DataLoader from 'dataloader';

const anyStatus = Object.values(WorkStatus);

export default (unchainedAPI: UnchainedCore) =>
  new DataLoader<{ workId: string }, Work | null>(
    async (queries) => {
      const workIds = [...new Set(queries.map((q) => q.workId).filter(Boolean))];

      const works = await unchainedAPI.modules.worker.findWorkQueue({ workIds, status: anyStatus });

      const workMap: Record<string, Work> = {};
      for (const work of works) {
        workMap[work._id] = work;
      }

      return queries.map((q) => workMap[q.workId] || null);
    },
    { cache: false },
  );
