import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRedisCache, type RedisCacheClient } from './redis.ts';

const createFakeClient = (overrides: Partial<RedisCacheClient> = {}) => {
  const published: [string, string][] = [];
  const listeners = new Map<string, (message: string) => void>();
  const readyListeners: (() => void)[] = [];
  const hashes = new Map<string, { generation: number; value: string }>();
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
    hGet: async (key) => hashes.get(key)?.value ?? null,
    del: async (key) => hashes.delete(key),
    eval: async (_script, { keys: [key], arguments: [generation, value] }) => {
      const current = hashes.get(key);
      if (current && (current.generation > Number(generation) || current.value === value)) return 0;
      hashes.set(key, { generation: Number(generation), value });
      return 1;
    },
    duplicate: () => subscriber,
    ...overrides,
  };
  const connectSubscriber = () => readyListeners.forEach((listener) => listener());
  return { client, published, listeners, hashes, connectSubscriber };
};

describe('createRedisCache', () => {
  it('publishes invalidations on the channel of its prefix and drops what other instances publish', async () => {
    const { client, published, listeners } = createFakeClient();
    const dropped: string[] = [];
    const adapter = createRedisCache({ client, keyPrefix: 'shop:' });
    adapter.subscribe({ drop: (key) => dropped.push(key), dropAll: () => undefined });

    await adapter.publish('payment-providers');
    assert.deepStrictEqual(published, [['shop:invalidations', 'payment-providers']]);

    listeners.get('shop:invalidations')!('delivery-providers');
    assert.deepStrictEqual(dropped, ['delivery-providers']);
  });

  it('stores values under the key prefix with their generation', async () => {
    const { client, hashes } = createFakeClient();
    const adapter = createRedisCache({ client, keyPrefix: 'shop:' });

    assert.strictEqual(await adapter.set('filter-product-ids:f1', '[["p1"],{}]', 2), true);
    assert.deepStrictEqual(hashes.get('shop:filter-product-ids:f1'), {
      generation: 2,
      value: '[["p1"],{}]',
    });
    assert.strictEqual(await adapter.get('filter-product-ids:f1'), '[["p1"],{}]');
    assert.strictEqual(await adapter.set('filter-product-ids:f1', '[[],{}]', 1), false);

    await adapter.delete('filter-product-ids:f1');
    assert.strictEqual(await adapter.get('filter-product-ids:f1'), undefined);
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
