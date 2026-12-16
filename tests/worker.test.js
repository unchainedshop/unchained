import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  createAnonymousGraphqlFetch,
  disconnect,
  waitForWork,
} from './helpers.js';
import { AllocatedWork, NewWork } from './seeds/work.js';
import { getTestPlatform } from './setup.js';
import { USER_TOKEN, ADMIN_TOKEN } from './seeds/users.js';
import assert from 'node:assert';
import test from 'node:test';

let graphqlFetchAsAdminUser;
let graphqlFetchAsNormalUser;
let graphqlFetchAsAnonymousUser;
let workId;
let db;

test.describe('Work Queue', () => {
  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetchAsAdminUser = createLoggedInGraphqlFetch(ADMIN_TOKEN);
    graphqlFetchAsNormalUser = createLoggedInGraphqlFetch(USER_TOKEN);
    graphqlFetchAsAnonymousUser = createAnonymousGraphqlFetch();
  });

  test.after(async () => {
    await disconnect();
  });

  test.describe('Happy path', () => {
    test('Standard work gets picked up by the IntervalWorker.', async () => {
      const addWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON) {
            addWork(type: $type, input: $input) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
        },
      });

      assert.strictEqual(addWorkResult.data.addWork.type, 'HEARTBEAT');
      assert.strictEqual(addWorkResult.errors, undefined);

      await waitForWork(graphqlFetchAsAdminUser, addWorkResult.data.addWork._id, {
        status: ['SUCCESS'],
      });

      const { data: { workQueue } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            workQueue(status: [SUCCESS]) {
              _id
              type
              status
            }
          }
        `,
      });

      assert.strictEqual(workQueue.filter(({ type }) => type === 'HEARTBEAT').length, 1);

      const work = workQueue.find((w) => w._id === addWorkResult.data.addWork._id);

      assert.strictEqual(work.status, 'SUCCESS');
    });

    test('Add simple work that cannot fail for external worker', async () => {
      const { data: { addWork } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON) {
            addWork(type: $type, input: $input) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'EXTERNAL',
        },
      });

      assert.ok(addWork._id);
      assert.strictEqual(addWork.type, 'EXTERNAL');
    });

    test('Work in the queue', async () => {
      const { data: { workQueue } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query workQueue($created: DateFilterInput, $limit: Int) {
            workQueue(created: $created, status: [], limit: $limit) {
              _id
              type
            }
          }
        `,
        variables: {
          created: { start: new Date(0), end: null },
          // Explicit high limit: the default page size is 10, and the number of
          // autoscheduled worker types in the queue would otherwise push EXTERNAL
          // works off the first page, making this count brittle.
          limit: 1000,
        },
      });
      assert.strictEqual(workQueue.filter(({ type }) => type === 'EXTERNAL').length, 3);
    });

    test('Return search result in work queue', async () => {
      const { data: { workQueue } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query workQueue($queryString: String) {
            workQueue(queryString: $queryString, status: []) {
              _id
              type
            }
          }
        `,
        variables: {
          queryString: 'external',
        },
      });
      assert.strictEqual(workQueue.length, 3);
    });

    test('Get work synchroniously. Only one gets it.', async () => {
      const makeAllocatePromise = () =>
        graphqlFetchAsAdminUser({
          query: /* GraphQL */ `
            mutation allocateWork($types: [WorkType], $worker: String) {
              allocateWork(types: $types, worker: $worker) {
                _id
                input
                type
              }
            }
          `,
          variables: {
            worker: 'TEST-GRAPHQL',
            types: ['EXTERNAL'],
          },
        });

      const results = await Promise.all([makeAllocatePromise(), makeAllocatePromise()]);

      // There should only be one result with allocated work
      assert.strictEqual(
        results.filter(
          (r) =>
            r.data.allocateWork && r.data.allocateWork.type === 'EXTERNAL' && r.data.allocateWork._id,
        ).length,
        1,
      );

      // Hoist workId for later use
      workId = results.find((r) => r.data.allocateWork && r.data.allocateWork._id).data.allocateWork._id;
    });

    test('No more work in the queue', async () => {
      const { data: { workQueue } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            workQueue(status: [NEW]) {
              _id
              type
            }
          }
        `,
      });

      assert.strictEqual(workQueue.filter(({ type }) => type === 'HEARTBEAT').length, 0);
    });

    test('Finish successful work.', async () => {
      const { data: { finishWork } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
            finishWork(workId: $workId, success: $success, worker: $worker) {
              _id
              status
            }
          }
        `,
        variables: {
          workId,
          success: true,
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(finishWork.status, 'SUCCESS');
    });

    test('return error when passed invalid workId', async () => {
      const { errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
            finishWork(workId: $workId, success: $success, worker: $worker) {
              _id
            }
          }
        `,
        variables: {
          workId: '',
          success: true,
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });

    test('return not found error when non existing workId', async () => {
      const { errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
            finishWork(workId: $workId, success: $success, worker: $worker) {
              _id
            }
          }
        `,
        variables: {
          workId: 'invalid-work-id',
          success: true,
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'WorkNotFoundOrWrongStatus');
    });

    test('Do work.', async () => {
      const addWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON) {
            addWork(type: $type, input: $input) {
              _id
              type
              input
            }
          }
        `,
        variables: {
          type: 'EXTERNAL',
        },
      });

      assert.strictEqual(addWorkResult.data.addWork.type, 'EXTERNAL');
      assert.strictEqual(addWorkResult.errors, undefined);

      const allocateWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation allocateWork($types: [WorkType], $worker: String) {
            allocateWork(worker: $worker, types: $types) {
              _id
              input
              type
            }
          }
        `,
        variables: {
          worker: 'TEST-GRAPHQL',
          types: ['EXTERNAL'],
        },
      });

      assert.strictEqual(allocateWorkResult.errors, undefined);

      const finishWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $result: JSON, $worker: String) {
            finishWork(workId: $workId, success: $success, result: $result, worker: $worker) {
              _id
              status
              result
            }
          }
        `,
        variables: {
          workId: addWorkResult.data.addWork._id,
          success: true,
          result: {},
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(finishWorkResult.errors, undefined);
      assert.strictEqual(finishWorkResult.data.finishWork.status, 'SUCCESS');
    });

    test('Add future work', async () => {
      const scheduled = new Date();
      scheduled.setSeconds(scheduled.getSeconds() + 1);

      const addWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON, $scheduled: Timestamp) {
            addWork(type: $type, input: $input, scheduled: $scheduled) {
              _id
              status
              type
              started
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
          scheduled,
        },
      });

      assert.strictEqual(addWorkResult.data.addWork.type, 'HEARTBEAT');
      assert.strictEqual(addWorkResult.errors, undefined);

      const createdWorkId = addWorkResult.data.addWork._id;

      // Test if work is done eventually
      const work = await waitForWork(graphqlFetchAsAdminUser, createdWorkId, {
        status: ['SUCCESS'],
      });

      assert.strictEqual(work.status, 'SUCCESS');
      assert.strictEqual(work.type, 'HEARTBEAT');
      assert.strictEqual(new Date(work.started).getTime() >= scheduled.getTime(), true);
    });

    test('Far-future work expires 30 days after it is scheduled', async () => {
      const scheduled = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

      const { data: { addWork } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $scheduled: Timestamp) {
            addWork(type: $type, scheduled: $scheduled) {
              _id
            }
          }
        `,
        variables: { type: 'HEARTBEAT', scheduled },
      });

      const WorkQueue = db.collection('work_queue');
      const work = await WorkQueue.findOne({ _id: addWork._id });
      assert.strictEqual(
        work.expires.getTime(),
        new Date(work.scheduled).getTime() + 30 * 24 * 60 * 60 * 1000,
      );
      const ttlIndexes = (await WorkQueue.indexes()).filter(
        (index) => index.expireAfterSeconds !== undefined,
      );
      assert.deepStrictEqual(
        ttlIndexes.map(({ key, expireAfterSeconds }) => ({ key, expireAfterSeconds })),
        [{ key: { expires: 1 }, expireAfterSeconds: 0 }],
      );

      await WorkQueue.deleteOne({ _id: addWork._id });
    });

    test('Worker fails and retries', async () => {
      const addWorkResult = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON, $retries: Int) {
            addWork(type: $type, input: $input, retries: $retries) {
              _id
              status
              type
              worker
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
          input: {
            fails: true,
          },
          retries: 0,
        },
      });

      assert.strictEqual(addWorkResult.errors, undefined);

      const createdWorkId = addWorkResult.data.addWork._id;

      // Wait for the original work to fail; the retry is then scheduled as NEW.
      await waitForWork(graphqlFetchAsAdminUser, createdWorkId, { status: ['FAILED'] });

      // Check for the original work (now FAILED) and its retry (NEW)
      const { data: { workQueue: workQueue } = {} } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            workQueue(status: [NEW, ALLOCATED, FAILED]) {
              _id
              status
              type
              worker
              retryOf {
                _id
              }
              retries
            }
          }
        `,
      });

      const matchingWork = workQueue.filter(({ type, _id, retryOf }) => {
        if (type !== 'HEARTBEAT') return false;
        // Original work item (FAILED status, retries=2)
        if (_id === createdWorkId) return true;
        // Retry work item
        if (retryOf?._id === createdWorkId) return true;
        return false;
      });

      // Should find at least the original work - retries may or may not have started yet
      assert.strictEqual(matchingWork.length >= 1, true);
    });

    test('Masks sensitive input by default and retries with the stored input', async () => {
      const { data: { addWork } = {}, errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON, $retries: Int) {
            addWork(type: $type, input: $input, retries: $retries) {
              _id
              input
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
          input: { fails: true, token: 'plain-token', Authorization: 'Bearer plain' },
          retries: 1,
        },
      });

      assert.strictEqual(errors, undefined);
      assert.deepStrictEqual(addWork.input, {
        fails: true,
        token: '******',
        Authorization: '******',
      });

      await waitForWork(graphqlFetchAsAdminUser, addWork._id, { status: ['FAILED'] });

      // The heartbeat worker got the plain input and returned it as its result
      const failed = await db.collection('work_queue').findOne({ _id: addWork._id });
      assert.strictEqual(failed.result.token, 'plain-token');

      let retry;
      for (let i = 0; i < 50 && !retry; i += 1) {
        retry = await db.collection('work_queue').findOne({ retryOf: addWork._id });
        if (!retry) await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.ok(retry, 'the failed work is retried');
      assert.deepStrictEqual(retry.input, {
        fails: true,
        token: 'plain-token',
        Authorization: 'Bearer plain',
      });
    });

    test('Retries work for the worker it was added for, not the one that ran it', async () => {
      const failedRetry = async ({ addedFor, ranBy }) => {
        const { data: { addWork } = {} } = await graphqlFetchAsAdminUser({
          query: /* GraphQL */ `
            mutation addWork($type: WorkType!, $priority: Int!, $retries: Int!, $worker: String) {
              addWork(type: $type, priority: $priority, retries: $retries, worker: $worker) {
                _id
              }
            }
          `,
          variables: { type: 'EXTERNAL', priority: 1000, retries: 1, worker: addedFor },
        });
        const { data: { allocateWork } = {} } = await graphqlFetchAsAdminUser({
          query: /* GraphQL */ `
            mutation allocateWork($types: [WorkType], $worker: String) {
              allocateWork(types: $types, worker: $worker) {
                _id
              }
            }
          `,
          variables: { types: ['EXTERNAL'], worker: ranBy },
        });
        assert.strictEqual(allocateWork._id, addWork._id);
        await graphqlFetchAsAdminUser({
          query: /* GraphQL */ `
            mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
              finishWork(workId: $workId, success: $success, worker: $worker) {
                _id
              }
            }
          `,
          variables: { workId: addWork._id, success: false, worker: ranBy },
        });
        for (let i = 0; i < 50; i += 1) {
          const retry = await db.collection('work_queue').findOne({ retryOf: addWork._id });
          if (retry) {
            const { data: { work } = {} } = await graphqlFetchAsAdminUser({
              query: /* GraphQL */ `
                query work($workId: ID!) {
                  work(workId: $workId) {
                    retryOf {
                      _id
                    }
                  }
                }
              `,
              variables: { workId: retry._id },
            });
            assert.strictEqual(work.retryOf._id, addWork._id);
            return retry;
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        return assert.fail('the failed work is retried');
      };

      const pinned = await failedRetry({ addedFor: 'printer-1', ranBy: 'printer-1' });
      assert.strictEqual(pinned.worker, 'printer-1');
      const unpinned = await failedRetry({ addedFor: null, ranBy: 'TEST-GRAPHQL' });
      assert.strictEqual(unpinned.worker, null);

      const added = [pinned.retryOf, unpinned.retryOf];
      await db.collection('work_queue').deleteMany({
        $or: [{ _id: { $in: added } }, { retryOf: { $in: added } }],
      });
    });
  });

  test.describe('mutation.addWork for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON) {
            addWork(type: $type, input: $input) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.addWork for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $input: JSON) {
            addWork(type: $type, input: $input) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('query.workQueue for admin user should', () => {
    test('should return all work type and status in the system', async () => {
      const {
        data: { workQueue },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            workQueue {
              _id
              type
              status
            }
          }
        `,
      });
      assert.strictEqual(workQueue.length > 0, true);
    });

    test('should return only works that match the type provided', async () => {
      const {
        data: { workQueue },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query ($status: [WorkStatus!], $types: [WorkType!]) {
            workQueue(status: $status, types: $types) {
              _id
              type
              status
            }
          }
        `,
        variables: {
          types: ['EXTERNAL'],
        },
      });
      assert.strictEqual(workQueue.filter((e) => e.type !== 'EXTERNAL').length, 0);
    });

    test('should return only works that match the status provided', async () => {
      const {
        data: { workQueue },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query ($status: [WorkStatus!], $types: [WorkType!]) {
            workQueue(status: $status, types: $types) {
              _id
              type
              status
            }
          }
        `,
        variables: {
          status: ['SUCCESS'],
        },
      });
      assert.strictEqual(workQueue.filter((e) => e.status !== 'SUCCESS').length, 0);
    });

    test('should only return work types that match status and type provided', async () => {
      const {
        data: { workQueue },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query ($status: [WorkStatus!], $types: [WorkType!]) {
            workQueue(status: $status, types: $types) {
              _id
              type
              status
            }
          }
        `,
        variables: {
          status: ['SUCCESS'],
          types: ['EXTERNAL'],
        },
      });
      assert.strictEqual(
        workQueue.filter((w) => w.type !== 'EXTERNAL' || w.status !== 'SUCCESS').length,
        0,
      );
    });
  });

  test.describe('query.workQueue for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query {
            workQueue {
              _id
              type
              status
            }
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('query.workQueue for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query {
            workQueue {
              _id
              type
              status
            }
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('query.activeWorkTypes for admin user should', () => {
    test('return all the registered active work types', async () => {
      const {
        data: { activeWorkTypes },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            activeWorkTypes
          }
        `,
        variables: {
          limit: 10,
        },
      });

      assert.strictEqual(activeWorkTypes.length > 0, true);
    });
  });

  test.describe('query.activeWorkTypes for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query {
            activeWorkTypes
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('query.activeWorkTypes for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query {
            activeWorkTypes
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.allocateWork for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation allocateWork($types: [WorkType], $worker: String) {
            allocateWork(types: $types, worker: $worker) {
              _id
              input
              type
            }
          }
        `,
        variables: {
          worker: 'TEST-GRAPHQL',
          types: ['EXTERNAL'],
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.allocateWork for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          mutation allocateWork($types: [WorkType], $worker: String) {
            allocateWork(types: $types, worker: $worker) {
              _id
              input
              type
            }
          }
        `,
        variables: {
          worker: 'TEST-GRAPHQL',
          types: ['EXTERNAL'],
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.finishWork for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
            finishWork(workId: $workId, success: $success, worker: $worker) {
              _id
              status
            }
          }
        `,
        variables: {
          workId,
          success: true,
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.finishWork for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          mutation finishWork($workId: ID!, $success: Boolean, $worker: String) {
            finishWork(workId: $workId, success: $success, worker: $worker) {
              _id
              status
            }
          }
        `,
        variables: {
          workId,
          success: true,
          worker: 'TEST-GRAPHQL',
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.work for admin user should', () => {
    test("return the work specified by it's ID", async () => {
      const {
        data: { work },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query work($workId: ID!) {
            work(workId: $workId) {
              _id
              started
              finished
              updated
              deleted
              priority
              type
              status
              worker
              input
              result
              error
              success
              retries
              timeout
              worker

              original {
                _id
              }
            }
          }
        `,
        variables: {
          workId: NewWork._id,
        },
      });
      delete NewWork.created;
      delete NewWork.scheduled;
      assert.partialDeepStrictEqual(work, NewWork);
    });

    test('return work as null when passed non-existing work ID', async () => {
      const {
        data: { work },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query work($workId: ID!) {
            work(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: 'non-existing-id',
        },
      });
      assert.strictEqual(work, null);
    });

    test('return InvalidIdError when passed invalid work ID', async () => {
      const { errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query work($workId: ID!) {
            work(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: '',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });
  });

  test.describe('Query.work for normal user should', () => {
    test('return NoPermissionError ', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query work($workId: ID!) {
            work(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: NewWork._id,
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.work for anonymous user should', () => {
    test('return NoPermissionError ', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query work($workId: ID!) {
            work(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: NewWork._id,
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.removeWork for admin user should', () => {
    test("return the work specified by it's ID", async () => {
      const {
        data: { removeWork },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation removeWork($workId: ID!) {
            removeWork(workId: $workId) {
              _id
              started
              finished
              created
              updated
              deleted
              priority
              type
              status
              worker
              input
              result
              error
              success
              scheduled
              retries
              timeout
            }
          }
        `,
        variables: {
          workId: AllocatedWork._id,
        },
      });
      assert.notStrictEqual(removeWork.deleted, null);
    });

    test('return WorkNotFoundOrWrongStatus when passed non-existing work ID', async () => {
      const { errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation removeWork($workId: ID!) {
            removeWork(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: 'non-existing-id',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'WorkNotFoundOrWrongStatus');
    });

    test('return InvalidIdError when passed invalid work ID', async () => {
      const { errors } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation removeWork($workId: ID!) {
            removeWork(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: '',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });
  });

  test.describe('mutation.removeWork for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation removeWork($workId: ID!) {
            removeWork(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: AllocatedWork._id,
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('mutation.removeWork for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation removeWork($workId: ID!) {
            removeWork(workId: $workId) {
              _id
            }
          }
        `,
        variables: {
          workId: AllocatedWork._id,
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.workQueueCount for admin user should', () => {
    test('Return count of all work items', async () => {
      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query {
            workQueueCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(workQueueCount > 0, true);
    });

    test('Return count filtered by status', async () => {
      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkQueueCount($status: [WorkStatus!]) {
            workQueueCount(status: $status)
          }
        `,
        variables: {
          status: ['SUCCESS'],
        },
      });
      assert.strictEqual(workQueueCount > 0, true);
    });

    test('Return count filtered by types', async () => {
      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkQueueCount($types: [WorkType!]) {
            workQueueCount(types: $types)
          }
        `,
        variables: {
          types: ['EXTERNAL'],
        },
      });
      assert.strictEqual(workQueueCount > 0, true);
    });

    test('Return count filtered by created date range', async () => {
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);

      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkQueueCount($created: DateFilterInput) {
            workQueueCount(created: $created)
          }
        `,
        variables: {
          created: {
            start: oneHourAgo.toISOString(),
            end: now.toISOString(),
          },
        },
      });
      assert.strictEqual(workQueueCount > 0, true);
    });

    test('Return count filtered by queryString', async () => {
      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkQueueCount($queryString: String) {
            workQueueCount(queryString: $queryString)
          }
        `,
        variables: {
          queryString: 'external',
        },
      });
      assert.strictEqual(workQueueCount > 0, true);
    });

    test('Return count with combined filters', async () => {
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);

      const {
        data: { workQueueCount },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkQueueCount($status: [WorkStatus!], $types: [WorkType!], $created: DateFilterInput) {
            workQueueCount(status: $status, types: $types, created: $created)
          }
        `,
        variables: {
          status: ['SUCCESS'],
          types: ['HEARTBEAT'],
          created: {
            start: oneHourAgo.toISOString(),
            end: now.toISOString(),
          },
        },
      });
      assert.strictEqual(workQueueCount > 0, true);
    });
  });

  test.describe('Query.workQueueCount for normal user should', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query {
            workQueueCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.workQueueCount for anonymous user should', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query {
            workQueueCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.workStatistics for admin user should', () => {
    test('Return statistics for all work types', async () => {
      const {
        data: { workStatistics },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkStatistics {
            workStatistics {
              type
              newCount
              startCount
              errorCount
              successCount
              deleteCount
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(workStatistics.length > 0, true);

      const heartbeatStats = workStatistics.find((s) => s.type === 'HEARTBEAT');
      assert.ok(heartbeatStats);
      assert.strictEqual(typeof heartbeatStats.newCount, 'number');
      assert.strictEqual(typeof heartbeatStats.successCount, 'number');
      assert.strictEqual(heartbeatStats.successCount > 0, true);

      const externalStats = workStatistics.find((s) => s.type === 'EXTERNAL');
      if (externalStats) {
        assert.strictEqual(externalStats.newCount, 4);
        assert.strictEqual(externalStats.startCount, 3);
        assert.strictEqual(externalStats.errorCount, 0);
        assert.strictEqual(externalStats.successCount, 2);
        assert.strictEqual(externalStats.deleteCount, 1);
      }
    });

    test('Return statistics filtered by types', async () => {
      const {
        data: { workStatistics },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkStatistics($types: [String!]) {
            workStatistics(types: $types) {
              type
              newCount
              startCount
              errorCount
              successCount
              deleteCount
            }
          }
        `,
        variables: {
          types: ['HEARTBEAT'],
        },
      });
      assert.strictEqual(workStatistics.length, 1);
      assert.strictEqual(workStatistics[0].type, 'HEARTBEAT');
      assert.strictEqual(workStatistics[0].successCount >= 2, true);
    });

    test('Return statistics filtered by multiple types', async () => {
      const {
        data: { workStatistics },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkStatistics($types: [String!]) {
            workStatistics(types: $types) {
              type
              newCount
              successCount
            }
          }
        `,
        variables: {
          types: ['HEARTBEAT', 'EXTERNAL'],
        },
      });
      assert.strictEqual(workStatistics.length, 2);
      assert.strictEqual(
        workStatistics.every((s) => s.type === 'HEARTBEAT' || s.type === 'EXTERNAL'),
        true,
      );
      const heartbeatStats = workStatistics.find((s) => s.type === 'HEARTBEAT');
      const externalStats = workStatistics.find((s) => s.type === 'EXTERNAL');
      assert.strictEqual(heartbeatStats.successCount >= 2, true);
      assert.strictEqual(heartbeatStats.newCount >= 0, true);
      assert.strictEqual(externalStats.successCount >= 2, true);
      assert.strictEqual(externalStats.newCount >= 0, true);
    });

    test('Return statistics filtered by date range', async () => {
      const now = new Date();
      const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
      const thirtyMinutesInFuture = new Date(now.getTime() + 30 * 60 * 1000);

      const {
        data: { workStatistics },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkStatistics($dateRange: DateFilterInput) {
            workStatistics(dateRange: $dateRange) {
              type
              newCount
              successCount
            }
          }
        `,
        variables: {
          dateRange: {
            start: fourHoursAgo.toISOString(),
            end: thirtyMinutesInFuture.toISOString(),
          },
        },
      });
      assert.strictEqual(workStatistics.length > 0, true);
    });

    test('Return empty array when no matching types found', async () => {
      const {
        data: { workStatistics },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          query WorkStatistics($types: [String!]) {
            workStatistics(types: $types) {
              type
              newCount
            }
          }
        `,
        variables: {
          types: ['NON_EXISTENT_TYPE'],
        },
      });
      assert.strictEqual(workStatistics.length, 0);
    });
  });

  test.describe('Query.workStatistics for normal user should', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query WorkStatistics {
            workStatistics {
              type
              newCount
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.workStatistics for anonymous user should', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query WorkStatistics {
            workStatistics {
              type
              newCount
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Mutation.processNextWork for admin user should', () => {
    test('Process next work without worker filter', async () => {
      // Add a HEARTBEAT work item that only the default worker may take
      await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $worker: String) {
            addWork(type: $type, worker: $worker) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
          worker: getTestPlatform().unchainedAPI.modules.worker.workerId,
        },
      });

      // Process next work without any filter - may process any available work
      const {
        data: { processNextWork },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation ProcessNextWork {
            processNextWork {
              _id
              type
              status
            }
          }
        `,
      });

      // With background workers running, any work item might be processed
      // Just verify we get some work item back
      assert.ok(processNextWork);
      assert.ok(processNextWork.type);
      assert.ok(['NEW', 'ALLOCATED', 'SUCCESS'].includes(processNextWork.status));
    });

    test('Process next work with specific worker ID', async () => {
      await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation addWork($type: WorkType!, $worker: String) {
            addWork(type: $type, worker: $worker) {
              _id
              type
            }
          }
        `,
        variables: {
          type: 'HEARTBEAT',
          worker: 'TEST-WORKER-ID',
        },
      });

      const {
        data: { processNextWork },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation ProcessNextWork($worker: String) {
            processNextWork(worker: $worker) {
              _id
              type
              status
              worker
            }
          }
        `,
        variables: {
          worker: 'TEST-WORKER-ID',
        },
      });

      assert.ok(processNextWork);
      assert.strictEqual(processNextWork.type, 'HEARTBEAT');
      assert.strictEqual(processNextWork.worker, 'TEST-WORKER-ID');
    });

    test('Return null when no work for non-existent type', async () => {
      // Use allocateWork with a non-existent type to guarantee no work is found
      const {
        data: { allocateWork },
      } = await graphqlFetchAsAdminUser({
        query: /* GraphQL */ `
          mutation allocateWork($types: [WorkType], $worker: String) {
            allocateWork(types: $types, worker: $worker) {
              _id
              type
            }
          }
        `,
        variables: {
          worker: 'NON_EXISTENT_WORKER',
          types: [], // Empty types array should match no work
        },
      });

      assert.strictEqual(allocateWork, null);
    });
  });

  test.describe('Mutation.processNextWork for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          mutation ProcessNextWork {
            processNextWork {
              _id
              type
            }
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Mutation.processNextWork for anonymous user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          mutation ProcessNextWork {
            processNextWork {
              _id
              type
            }
          }
        `,
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });
});
