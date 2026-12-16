import { generateDbFilterById, type MigrationRepository } from '@unchainedshop/mongodb';
import { WorkQueueCollection } from '../db/WorkQueueCollection.ts';

export default function migrateFailedWorkRetries(repository: MigrationRepository) {
  repository?.register({
    id: 20261216120000,
    name: 'Link the retries older versions added to the failed work they retry',
    up: async ({ logger }) => {
      const WorkQueue = await WorkQueueCollection(repository.db);
      const failedWork = WorkQueue.find({ success: false, retries: { $gt: 0 } }).sort({ created: 1 });
      const unforkedRetries = new Set<string>();
      let waiting = 0;

      for await (const work of failedWork) {
        const retry = await WorkQueue.findOneAndUpdate(
          {
            type: work.type,
            input: work.input ?? null,
            originalWorkId: work.originalWorkId || work._id,
            retries: work.retries - 1,
            retryOf: { $exists: false },
          },
          { $set: { retryOf: work._id } },
          { sort: { created: 1 } },
        );
        if (!retry) {
          waiting += 1;
          continue;
        }
        await WorkQueue.updateOne(generateDbFilterById(work._id), { $set: { retries: 0 } });
        if (!work.originalWorkId || unforkedRetries.has(work._id)) unforkedRetries.add(retry._id);
      }

      await WorkQueue.updateMany(
        { _id: { $in: [...unforkedRetries] } },
        { $unset: { originalWorkId: true } },
      );
      logger?.info(`Work retries: ${waiting} failed work item(s) wait for their retry`);
    },
  });
}
