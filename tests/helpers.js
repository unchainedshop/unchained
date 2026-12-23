import { setTimeout } from 'node:timers/promises';
import { after } from 'node:test';
import { parseSetCookie } from 'cookie';
import { Collection } from 'mongodb';
import { createMemoryCache, setCacheAdapter } from '@unchainedshop/cache';
import { filtersSettings } from '@unchainedshop/core-filters';
import {
  initializeTestPlatform,
  shutdownTestPlatform,
  getTestPlatform,
  getServerPort,
  clearCapturedAuditEvents,
} from './setup.js';
import seedLocaleData from './seeds/locale-data.js';
import seedUsers, { ADMIN_TOKEN } from './seeds/users.js';
import seedProducts from './seeds/products.js';
import seedDeliveries from './seeds/deliveries.js';
import seedPayments from './seeds/payments.js';
import seedWarehousings from './seeds/warehousings.js';
import seedOrders from './seeds/orders.js';
import seedQuotations from './seeds/quotations.js';
import seedFilters from './seeds/filters.js';
import seedAssortments from './seeds/assortments.js';
import seedBookmarks from './seeds/bookmark.js';
import seedEnrollment from './seeds/enrollments.js';
import seedWorkQueue from './seeds/work.js';
import seedEvents from './seeds/events.js';
import seedTokens from './seeds/tokens.js';

// @ts-expect-error
Collection.prototype.findOrInsertOne = async function findOrInsertOne(doc, ...args) {
  try {
    const { insertedId } = await this.insertOne(doc, ...args);
    return this.findOne({ _id: insertedId }, ...args);
  } catch {
    return this.findOne({ _id: doc._id }, ...args);
  }
};

export const getConnection = () => null;

export { getServerPort } from './setup.js';

export const getServerBaseUrl = () => {
  const port = getServerPort();
  return `http://localhost:${port}`;
};

export const disconnect = async () => {
  // No-op - the platform shuts down once after all tests (see globalSetup)
};

export const setupDatabase = async () => {
  // Lazy initialization - ensure platform is running
  await initializeTestPlatform();

  const { db } = getTestPlatform();

  // Give each test file a clean slate of captured audit events
  clearCapturedAuditEvents();

  const collections = await db.collections();
  await Promise.all(collections.map(async (collection) => collection.deleteMany({})));
  setCacheAdapter(createMemoryCache());

  await seedLocaleData(db);
  await seedUsers(db);
  await seedProducts(db);
  await seedDeliveries(db);
  await seedPayments(db);
  await seedWarehousings(db);
  await seedOrders(db);
  await seedQuotations(db);
  await seedFilters(db);
  await seedAssortments(db);
  await seedBookmarks(db);
  await seedEnrollment(db);
  await seedWorkQueue(db);
  await seedEvents(db);
  await seedTokens(db);

  return [db, null];
};

export const setMemberships = (filterId, productIds, productIdMap) =>
  filtersSettings.productIds.set(filterId, [productIds, productIdMap]);

export const createAnonymousGraphqlFetch = () => {
  return createLoggedInGraphqlFetch(null);
};

export const createLoggedInGraphqlFetch = (token = ADMIN_TOKEN) => {
  const port = getServerPort();
  const url = `http://localhost:${port}/graphql`;

  return async ({ query, variables, headers, ...options }) => {
    const requestHeaders = {
      'Content-Type': 'application/json',
      accept: 'application/graphql-response+json, application/json',
      ...(token ? { authorization: token } : {}),
      ...(headers || {}),
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({ query, variables, ...options }),
    });

    const data = await response.json();
    return {
      data: data.data,
      errors: data.errors,
      extensions: data.extensions,
      headers: response.headers,
      status: response.status,
    };
  };
};

// The token cookie a response sets: its value, '' when the response deletes it
export const tokenCookieOf = (headers) =>
  headers
    .getSetCookie()
    .map((setCookie) => parseSetCookie(setCookie))
    .findLast(({ name }) => name === 'unchained_token')?.value;

// Poll an already-enqueued work item until it reaches one of `status` (default the
// terminal states), then return the work object. Use this instead of a fixed sleep:
// a sleep races real processing, and a worker that outlives the test can race the next
// test file's reseed (--test-isolation=none shares the process).
export const waitForWork = async (graphqlFetch, workId, { status = ['SUCCESS', 'FAILED'] } = {}) => {
  for (let i = 0; i < 100; i++) {
    const { data: { work } = {} } = await graphqlFetch({
      query: /* GraphQL */ `
        query Work($workId: ID!) {
          work(workId: $workId) {
            _id
            status
            started
            type
            worker
          }
        }
      `,
      variables: { workId },
    });
    if (work && status.includes(work.status)) return work;
    await setTimeout(100);
  }
  throw new Error(`Work ${workId} did not reach ${status.join('/')} in time`);
};

// Wait until the background workers have run all due work and added its retries, so the
// events of a previous test file's work can't land in the next reseed.
export const waitForBackgroundWork = async () => {
  const workQueue = getTestPlatform().db.collection('work_queue');
  let busyTypes = [];
  for (let i = 0; i < 100; i++) {
    busyTypes = await workQueue.distinct('type', {
      deleted: null,
      $or: [
        { finished: null, scheduled: { $lte: new Date() } },
        { success: false, retries: { $gt: 0 } },
      ],
    });
    if (!busyTypes.length) return;
    await setTimeout(100);
  }
  throw new Error(`The background workers did not run ${busyTypes.join(', ')} in time`);
};

// Enqueue a work item, wait for it to finish, and return its terminal status.
export const runWorkToCompletion = async (graphqlFetch, type, input) => {
  const { data } = await graphqlFetch({
    query: /* GraphQL */ `
      mutation AddWork($type: WorkType!, $input: JSON) {
        addWork(type: $type, input: $input) {
          _id
        }
      }
    `,
    variables: { type, input },
  });
  const work = await waitForWork(graphqlFetch, data.addWork._id);
  return work.status;
};

export const putFile = async (file, { url, type }) => {
  const signal = AbortSignal.timeout(5000);
  const response = await fetch(url, {
    signal,
    method: 'PUT',
    body: file,
    // @ts-expect-error
    duplex: 'half',
    headers: type
      ? {
          'Content-Type': type,
        }
      : undefined,
  });
  if (response.ok) {
    return response.text();
  }
  const errorText = await response.text().catch(() => 'Could not read error body');
  return Promise.reject(
    new Error(`PUT ${url} failed: ${response.status} ${response.statusText} - ${errorText}`),
  );
};

export async function globalSetup() {
  // --test-force-exit does not await globalTeardown, but it awaits the after() hooks of the root
  // test, which an after() called here belongs to. The timeout keeps a stuck shutdown from hanging
  // the run.
  after(shutdownTestPlatform, { timeout: 30_000 });
  await initializeTestPlatform();
  await setupDatabase();
}

export async function globalTeardown() {
  // Fallback; a no-op once the after() hook of globalSetup has shut the platform down
  await shutdownTestPlatform();
}
