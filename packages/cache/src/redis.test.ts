import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRedisCache, type RedisCacheClient } from './redis.ts';

const createFakeClient = (overrides: Partial<RedisCacheClient> = {}) => {
  const published: [string, string][] = [];
  const listeners = new Map<string, (message: string) => void>();
  const readyListeners: (() => void)[] = [];
  const values = new Map<string, string>();
  const subscriber = {
    isOpen: true,
    isReady: true,
    connect: async () => undefined,
    destroy: () => undefined,
    on: (event: string, listener: () => void) => {
      if (event === 'ready') readyListeners.push(listener);
    },
    subscribe: async (channel: string, listener: (message: string) => void) => {
      listeners.set(channel, listener);
    },
  } as unknown as RedisCacheClient;
  const client: RedisCacheClient = {
    isOpen: true,
    isReady: true,
    connect: async () => undefined,
    destroy: () => undefined,
    on: () => undefined,
    publish: async (channel, message) => {
      published.push([channel, message]);
    },
    subscribe: async () => undefined,
    get: async (key) => values.get(key) ?? null,
    set: async (key, value, { condition, GET }) => {
      const previous = values.get(key) ?? null;
      if (condition === 'NX' && previous !== null) return null;
      values.set(key, value);
      return GET ? previous : 'OK';
    },
    del: async (key) => values.delete(key),
    duplicate: () => subscriber,
    ...overrides,
  };
  const connectSubscriber = () => readyListeners.forEach((listener) => listener());
  return { client, published, listeners, values, connectSubscriber };
};

describe('createRedisCache', () => {
  it('publishes invalidations on the channel of its prefix and database and drops what other instances publish', async () => {
    const { client, published, listeners } = createFakeClient({ options: { database: 3 } });
    const dropped: string[] = [];
    const adapter = createRedisCache({ client, prefix: 'shop:' });
    adapter.subscribe({ drop: (key) => dropped.push(key), dropAll: () => undefined });

    await adapter.publish('payment-providers');
    assert.deepStrictEqual(published, [['shop:3:invalidations', 'payment-providers']]);

    listeners.get('shop:3:invalidations')!('delivery-providers');
    assert.deepStrictEqual(dropped, ['delivery-providers']);
  });

  it('stores values under the key prefix and fills only missing ones on request', async () => {
    const { client, values } = createFakeClient();
    const adapter = createRedisCache({ client, prefix: 'shop:' });

    assert.strictEqual(await adapter.set('filter-product-ids:f1', '[["p1"],{}]'), true);
    assert.strictEqual(values.get('shop:filter-product-ids:f1'), '[["p1"],{}]');
    assert.strictEqual(await adapter.get('filter-product-ids:f1'), '[["p1"],{}]');
    assert.strictEqual(await adapter.set('filter-product-ids:f1', '[["p1"],{}]'), false);
    assert.strictEqual(
      await adapter.set('filter-product-ids:f1', '[[],{}]', { ifMissing: true }),
      false,
    );

    await adapter.delete('filter-product-ids:f1');
    assert.strictEqual(await adapter.get('filter-product-ids:f1'), undefined);
    assert.strictEqual(await adapter.set('filter-product-ids:f1', '[[],{}]', { ifMissing: true }), true);
  });

  it('drops every cached value whenever the subscription connects', () => {
    const { client, connectSubscriber } = createFakeClient();
    let dropAllCalls = 0;
    createRedisCache({ client }).subscribe({
      drop: () => undefined,
      dropAll: () => {
        dropAllCalls += 1;
      },
    });

    connectSubscriber();
    connectSubscriber();
    assert.strictEqual(dropAllCalls, 2);
  });

  it('refuses commands while the client is not ready', async () => {
    const { client } = createFakeClient({ isReady: false });

    await assert.rejects(createRedisCache({ client }).get('payment-providers'), /not connected/);
  });

  it('gives up on a command that gets no answer within the timeout', async () => {
    const { client } = createFakeClient({ publish: () => new Promise(() => undefined) });

    await assert.rejects(
      createRedisCache({ client, timeout: 10 }).publish('payment-providers'),
      /within 10 ms/,
    );
  });
});
