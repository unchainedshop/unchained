import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { after, before, describe, it } from 'node:test';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { getEmitAdapter, setEmitAdapter, subscribe } from '@unchainedshop/events';
import type { Migration } from '@unchainedshop/mongodb';
import {
  configureWorkerModule,
  WorkerEventTypes,
  type Work,
  type WorkerSettingsOptions,
} from './configureWorkerModule.ts';

describe('Worker module', { timeout: 15000 }, () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let previousAdapter: ReturnType<typeof getEmitAdapter>;
  const payloads: { eventName: string; payload: any }[] = [];

  const db = () => client.db('worker-events-test');
  const workQueue = () => db().collection<Work>('work_queue');
  const configure = async (options?: WorkerSettingsOptions) => {
    await workQueue().deleteMany({});
    payloads.length = 0;
    return configureWorkerModule({ db: db(), options } as any);
  };

  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server!.getUri());
    await configure();

    // A throwaway emitter keeps these subscriptions away from the events of later suites
    previousAdapter = getEmitAdapter();
    const emitter = new EventEmitter();
    setEmitAdapter({
      publish: (eventName, data) => emitter.emit(eventName, data),
      subscribe: (eventName, callback) => emitter.on(eventName, callback),
    });
    for (const eventName of Object.values(WorkerEventTypes)) {
      subscribe<Work>(eventName, ({ payload }) => {
        payloads.push({ eventName, payload: structuredClone(payload) });
      });
    }
  });

  after(async () => {
    setEmitAdapter(previousAdapter);
    await client.close();
    await server?.stop();
  });

  const eventsOf = (workId: string) =>
    payloads.filter(({ payload }) => (payload.work || payload)._id === workId);

  it('masks the default fields in event payloads and returns the stored work', async () => {
    const worker = await configure();
    const input = { token: 'plain-token', accessToken: 'plain-access', locale: 'de' };

    const added = await worker.addWork({ type: 'TEST_EVENTS', input });
    const allocated = await worker.allocateWork({ types: ['TEST_EVENTS'], worker: 'test' });
    const finished = await worker.finishWork(added._id, {
      success: true,
      result: { password: 'plain-password' },
      worker: 'test',
    });

    assert.deepEqual(added.input, input);
    assert.deepEqual(allocated?.input, input);
    assert.deepEqual(finished?.input, input);
    assert.deepEqual(finished?.result, { password: 'plain-password' });

    const events = eventsOf(added._id);
    assert.deepEqual(
      events.map(({ eventName }) => eventName),
      [WorkerEventTypes.ADDED, WorkerEventTypes.ALLOCATED, WorkerEventTypes.FINISHED],
    );
    for (const { payload } of events) {
      assert.deepEqual(payload.input, { token: '******', accessToken: '******', locale: 'de' });
      assert.ok(payload.created instanceof Date);
    }
    assert.deepEqual(events[2].payload.result, { password: '******' });
  });

  it('masks the configured fields only', async () => {
    const worker = await configure({ blacklistedVariables: ['LOCALE'] });

    const added = await worker.addWork({ type: 'TEST_EVENTS', input: { token: 'a', locale: 'de' } });

    assert.deepEqual(added.input, { token: 'a', locale: 'de' });
    assert.deepEqual(eventsOf(added._id)[0].payload.input, { token: 'a', locale: '******' });
  });

  it('masks nothing with an empty list', async () => {
    const worker = await configure({ blacklistedVariables: [] });

    const added = await worker.addWork({ type: 'TEST_EVENTS', input: { token: 'a' } });

    assert.deepEqual(eventsOf(added._id)[0].payload.input, { token: 'a' });
  });

  const attempt = async (
    worker: Awaited<ReturnType<typeof configure>>,
    work: Partial<Pick<Work, 'retries' | 'input' | 'worker' | 'originalWorkId'>> = {},
    { success = false, ranBy = 'test' } = {},
  ) => {
    const added = await worker.addWork({ type: 'TEST_RETRIES', retries: 1, ...work });
    await worker.allocateWork({ types: ['TEST_RETRIES'], worker: ranBy });
    return worker.finishWork(added._id, { success, worker: ranBy });
  };

  const retriesLeft = async (work: Work | null) =>
    (await workQueue().findOne({ _id: work!._id }))?.retries;

  it('finishes allocated work once', async () => {
    const worker = await configure();
    const added = await worker.addWork({ type: 'TEST_RETRIES', retries: 1 });
    await worker.allocateWork({ types: ['TEST_RETRIES'], worker: 'test' });

    const finishes = await Promise.all([
      worker.finishWork(added._id, { success: false, worker: 'test' }),
      worker.finishWork(added._id, { success: false, worker: 'test' }),
    ]);

    assert.equal(finishes.filter(Boolean).length, 1);
  });

  it('pending work includes an outstanding retry until the replacement takes over', async () => {
    const worker = await configure();
    await attempt(worker, {}, { success: true });
    await attempt(worker, { retries: 0 });
    const failed = await attempt(worker);
    const pending = () => worker.findPendingWork('TEST_RETRIES');
    assert.deepEqual(
      (await pending()).map((work) => work._id),
      [failed!._id],
    );
    await worker.addPendingRetries();
    assert.deepEqual(
      (await pending()).map((work) => work.retryOf),
      [failed!._id],
    );
  });

  it('adds one retry per failed attempt, for the worker it was added for, 5 s after it failed', async () => {
    const worker = await configure();
    const failed = await attempt(worker, { worker: 'pinned', input: { a: 1 } }, { ranBy: 'pinned' });
    const forked = await attempt(worker, { originalWorkId: 'message' });
    // Another instance sees the same failure, also when this one stopped before adding the retry
    const otherInstance = await configureWorkerModule({ db: db() } as any);

    await Promise.all([worker.addPendingRetries(), otherInstance.addPendingRetries()]);

    const retries = await workQueue().find({ retryOf: failed!._id }).toArray();
    assert.equal(retries.length, 1);
    assert.equal(retries[0].originalWorkId, null);
    assert.equal(retries[0].retries, 0);
    assert.equal(retries[0].worker, 'pinned');
    assert.deepEqual(retries[0].input, { a: 1 });
    assert.equal(retries[0].scheduled.getTime(), failed!.finished!.getTime() + 5000);
    assert.equal(await retriesLeft(failed), 0);
    assert.equal((await workQueue().findOne({ retryOf: forked!._id }))?.originalWorkId, 'message');
  });

  it('adds the retry transformRetry returns, none for null, and tries again after a throw', async () => {
    const worker = await configure({
      transformRetry: async (retry, failedWork) => {
        if (failedWork.input.skip) return null;
        if (failedWork.input.broken) throw new Error('broken');
        return { ...retry, scheduled: new Date(0), worker: failedWork.worker };
      },
    });
    const changed = await attempt(worker, {}, { ranBy: 'printer' });
    const skipped = await attempt(worker, { input: { skip: true } });
    const broken = await attempt(worker, { input: { broken: true } });

    await worker.addPendingRetries();

    const retryOf = (work: Work | null) => workQueue().findOne({ retryOf: work!._id });
    assert.equal((await retryOf(changed))?.worker, 'printer');
    assert.equal((await retryOf(changed))?.scheduled.getTime(), 0);
    assert.equal(await retryOf(skipped), null);
    assert.equal(await retriesLeft(skipped), 0);
    assert.equal(await retryOf(broken), null);
    assert.equal(await retriesLeft(broken), 1);
  });

  it('links the retries older versions added and retries failed work without one', async () => {
    const worker = await configure();
    const migrations = new Map<number, Migration>();
    await configureWorkerModule({
      db: db(),
      migrationRepository: {
        db: db(),
        migrations,
        register: (migration) => migrations.set(migration.id, migration),
        allMigrations: () => [...migrations.values()],
      },
    } as any);
    const at = (second: number) => new Date(second * 1000);
    const works: Partial<Work>[] = [
      // Failed twice, retried each time
      { _id: 'first', input: { n: 1 }, success: false, retries: 2, created: at(0), finished: at(1) },
      {
        _id: 'second',
        input: { n: 1 },
        success: false,
        retries: 1,
        originalWorkId: 'first',
        created: at(2),
        finished: at(3),
      },
      { _id: 'third', input: { n: 1 }, retries: 0, originalWorkId: 'first', created: at(4) },
      // Mails of a message, the retry of the mail to a got lost
      {
        _id: 'mail-a',
        input: { to: 'a' },
        success: false,
        retries: 20,
        originalWorkId: 'message',
        created: at(0),
        finished: at(1),
      },
      {
        _id: 'mail-b',
        input: { to: 'b' },
        success: false,
        retries: 20,
        originalWorkId: 'message',
        created: at(0),
        finished: at(1),
      },
      {
        _id: 'mail-b-retry',
        input: { to: 'b' },
        retries: 19,
        originalWorkId: 'message',
        created: at(2),
      },
      { _id: 'new', input: { n: 2 }, retries: 3, created: at(5) },
    ];
    await workQueue().insertMany(
      works.map((work) => ({ type: 'TEST_RETRIES', scheduled: work.created, ...work }) as Work),
    );

    await migrations.get(20261216120000)!.up({ logger: undefined, unchainedAPI: undefined } as any);
    await worker.addPendingRetries();

    const stored = await workQueue()
      .find({}, { sort: { created: 1, _id: 1 } })
      .toArray();
    assert.deepEqual(
      stored.map(({ _id, retries, retryOf, originalWorkId }) => [
        retryOf === 'mail-a' ? 'mail-a-retry' : _id,
        retries,
        retryOf,
        originalWorkId,
      ]),
      [
        ['first', 0, undefined, undefined],
        ['mail-a', 0, undefined, 'message'],
        ['mail-b', 0, undefined, 'message'],
        ['mail-b-retry', 19, 'mail-b', 'message'],
        ['second', 0, 'first', undefined],
        ['third', 0, 'second', undefined],
        ['new', 3, undefined, undefined],
        ['mail-a-retry', 19, 'mail-a', 'message'],
      ],
    );
  });
});
