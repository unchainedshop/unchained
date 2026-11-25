import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRedisInvalidation, type RedisInvalidationClient } from './redis.ts';

const createFakeClient = (overrides: Partial<RedisInvalidationClient> = {}) => {
  const published: [string, string][] = [];
  const listeners = new Map<string, (message: string) => void>();
  const readyListeners: (() => void)[] = [];
  const subscriber: RedisInvalidationClient = {
    isOpen: true,
    isReady: true,
    connect: async () => undefined,
    destroy: () => undefined,
    on: (event, listener) => {
      if (event === 'ready') readyListeners.push(listener);
    },
    publish: async () => undefined,
    subscribe: async (channel, listener) => {
      listeners.set(channel, listener);
    },
    duplicate: () => subscriber,
  };
  const client: RedisInvalidationClient = {
    isOpen: true,
    isReady: true,
    connect: async () => undefined,
    destroy: () => undefined,
    on: () => undefined,
    publish: async (channel, message) => {
      published.push([channel, message]);
    },
    subscribe: async () => undefined,
    duplicate: () => subscriber,
    ...overrides,
  };
  const connectSubscriber = () => readyListeners.forEach((listener) => listener());
  return { client, published, listeners, connectSubscriber };
};

describe('createRedisInvalidation', () => {
  it('publishes keys on the channel and drops the keys other instances publish', async () => {
    const { client, published, listeners } = createFakeClient();
    const dropped: string[] = [];
    const invalidation = createRedisInvalidation({ client, channel: 'shop:cache' });
    invalidation.subscribe({ drop: (key) => dropped.push(key), dropAll: () => undefined });

    await invalidation.publish('payment-providers');
    assert.deepStrictEqual(published, [['shop:cache', 'payment-providers']]);

    listeners.get('shop:cache')!('delivery-providers');
    assert.deepStrictEqual(dropped, ['delivery-providers']);
  });

  it('drops every cached value whenever the subscription connects', () => {
    const { client, connectSubscriber } = createFakeClient();
    let dropAllCalls = 0;
    createRedisInvalidation({ client }).subscribe({
      drop: () => undefined,
      dropAll: () => {
        dropAllCalls += 1;
      },
    });

    connectSubscriber();
    connectSubscriber();
    assert.strictEqual(dropAllCalls, 2);
  });

  it('refuses to publish while the client is not ready', async () => {
    const { client } = createFakeClient({ isReady: false });

    await assert.rejects(
      createRedisInvalidation({ client }).publish('payment-providers'),
      /not connected/,
    );
  });

  it('gives up on a publish that gets no answer within the timeout', async () => {
    const { client } = createFakeClient({ publish: () => new Promise(() => undefined) });

    await assert.rejects(
      createRedisInvalidation({ client, timeout: 10 }).publish('payment-providers'),
      /within 10 ms/,
    );
  });
});
