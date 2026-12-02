import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { type CommandStartedEvent, type Db, type Document, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Migration } from '@unchainedshop/mongodb';
import { WorkQueueCollection } from '../db/WorkQueueCollection.ts';
import { configureWorkerModule } from './configureWorkerModule.ts';

const due = new Date('2025-01-01T00:00:00Z');
const job = (_id: string, fields: Document = {}) => ({
  _id,
  type: 'EMAIL',
  priority: 0,
  scheduled: due,
  created: due,
  ...fields,
});

describe('Work allocation', { timeout: 30000 }, () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;
  let worker: Awaited<ReturnType<typeof configureWorkerModule>>;
  const queue = () => db.collection<Document & { _id: string }>('work_queue');
  const claim = () => worker.allocateWork({ types: ['EMAIL'], worker: 'worker-a' });

  before(async () => {
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server!.getUri(), {
      monitorCommands: true,
    });
    db = client.db('worker-allocation-test');
    const migrations = new Map<number, Migration>();
    worker = await configureWorkerModule({
      db,
      migrationRepository: {
        db,
        migrations,
        register: (migration) => migrations.set(migration.id, migration),
        allMigrations: () => [...migrations.values()],
      },
    });
  });

  beforeEach(async () => {
    await queue().deleteMany({});
  });

  after(async () => {
    await client.close();
    await server?.stop();
  });

  it('skips future work, other types and jobs assigned to other workers', async () => {
    assert.equal(await claim(), null);
    await queue().insertMany([
      job('future', { scheduled: new Date(Date.now() + 86400000) }),
      job('other-type', { type: 'PRINT' }),
      job('other-worker', { worker: 'worker-b' }),
      job('unassigned', { worker: null, priority: 2 }),
      job('empty-worker', { worker: '', priority: 1 }),
      job('assigned', { worker: 'worker-a' }),
    ]);
    assert.equal((await claim())?._id, 'unassigned');
    assert.equal((await claim())?._id, 'empty-worker');
    assert.equal((await claim())?._id, 'assigned');
    assert.equal(await claim(), null);
  });

  it('resolves priority ties by original work ID and then creation time', async () => {
    await queue().insertMany([
      job('low', { priority: 1 }),
      job('last', { priority: 2, originalWorkId: 'b' }),
      job('later', { priority: 2, originalWorkId: 'a', created: new Date(due.getTime() + 1) }),
      job('first', { priority: 2, originalWorkId: 'a' }),
    ]);
    for (const id of ['first', 'later', 'last', 'low']) assert.equal((await claim())?._id, id);
  });

  it('allows only one concurrent claim of the same job', async () => {
    await queue().insertOne(job('only'));
    const claims = await Promise.all(Array.from({ length: 8 }, claim));
    assert.deepEqual(
      claims.filter((work) => work !== null).map((work) => work._id),
      ['only'],
    );
    assert.deepEqual(await worker.allocationMap(), { EMAIL: 1 });
  });

  it('uses field presence for legacy records with missing or null timestamps', async () => {
    await queue().insertMany([
      job('missing'),
      job('null-start', { started: null }),
      job('active', { type: 'PRINT', started: due }),
      job('null-finish', { started: due, finished: null }),
      job('null-delete', { deleted: null }),
      job('deleted-active', { started: due, deleted: null }),
    ]);
    assert.deepEqual(await worker.allocationMap(), { EMAIL: 1, PRINT: 1 });
    assert.equal((await claim())?._id, 'missing');
    assert.equal(await claim(), null);
  });

  it('uses the claim and allocation indexes without scanning completed history', async () => {
    // Capture the real worker commands so changes to their filters or sort reach the plan checks.
    const commands = new Map<string, Document>();
    const remember = ({ commandName, command, databaseName }: CommandStartedEvent) => {
      if (databaseName === db.databaseName) commands.set(commandName, command);
    };
    client.on('commandStarted', remember);
    try {
      await claim();
      await worker.allocationMap();
    } finally {
      client.off('commandStarted', remember);
    }
    await queue().insertMany(
      Array.from({ length: 4000 }, (_, i) => job(`done-${i}`, { started: due, finished: due })),
    );
    await queue().insertMany([job('active', { started: due }), job('ready')]);

    const claimCommand = commands.get('findAndModify');
    const countCommand = commands.get('aggregate');
    assert.ok(claimCommand && countCommand);
    assert.ok(!('hint' in claimCommand) && !('hint' in countCommand));
    const { findAndModify, query, sort, update } = claimCommand;
    const { aggregate, pipeline } = countCommand;
    const explain = (command: Document) => db.command({ explain: command, verbosity: 'executionStats' });

    const claimPlan = await explain({ findAndModify, query, sort, update });
    const claimWinner = JSON.stringify(claimPlan.queryPlanner.winningPlan);
    assert.match(claimWinner, /"indexName":"work_queue_claim"/);
    assert.doesNotMatch(claimWinner, /"stage":"SORT"/);
    assert.ok(claimPlan.executionStats.totalDocsExamined <= 4);
    assert.ok(claimPlan.executionStats.totalKeysExamined <= 8);

    const countPlan = await explain({ aggregate, pipeline, cursor: {} });
    // Classic aggregation explains its cursor separately. SBE can execute the group inside the query plan.
    const cursor = countPlan.stages?.find((stage: Document) => stage.$cursor)?.$cursor ?? countPlan;
    assert.match(
      JSON.stringify(cursor.queryPlanner.winningPlan),
      /"indexName":"work_queue_allocated_by_type"/,
    );
    assert.ok(cursor.executionStats.totalDocsExamined <= 4);
    assert.ok(cursor.executionStats.totalKeysExamined <= 8);
  });

  it('preserves existing indexes if a new index name conflicts', async () => {
    const otherDb = client.db('worker-allocation-index-conflict-test');
    const collection = otherDb.collection('work_queue');
    try {
      await collection.createIndex({ custom: 1 }, { name: 'work_queue_claim' });
      await WorkQueueCollection(otherDb);
      const indexes = await collection.indexes();
      assert.deepEqual(indexes.find(({ name }) => name === 'work_queue_claim')?.key, { custom: 1 });
      assert.ok(indexes.some(({ name }) => name === 'work_queue_allocated_by_type'));
      assert.ok(indexes.some(({ expireAfterSeconds }) => expireAfterSeconds === 0));
    } finally {
      await collection.drop();
    }
  });
});
