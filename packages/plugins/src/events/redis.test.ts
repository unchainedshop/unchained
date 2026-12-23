import assert from 'node:assert/strict';
import test from 'node:test';
import type { createClient } from '@redis/client';
import { RedisEventEmitter } from './redis.ts';

const fakeRedis = (publish = () => Promise.resolve(0)) => {
  const clients: { connected: boolean; listeners: ((message: string) => void)[] }[] = [];
  const createRedisClient = (() => {
    const client = { connected: false, listeners: [] as ((message: string) => void)[] };
    clients.push(client);
    return {
      get isOpen() {
        return client.connected;
      },
      get isReady() {
        return client.connected;
      },
      on: () => undefined,
      connect: async () => {
        client.connected = true;
      },
      publish,
      subscribe: async (_eventName: string, listener: (message: string) => void) => {
        client.listeners.push(listener);
      },
      destroy: () => {
        client.connected = false;
      },
    };
  }) as unknown as typeof createClient;
  return { clients, createRedisClient };
};

test('RedisEventEmitter connects and delivers an event to every subscriber', () => {
  const { clients, createRedisClient } = fakeRedis();
  const adapter = RedisEventEmitter(createRedisClient);
  const received: string[] = [];

  adapter.subscribe('ORDER_CHECKOUT', () => received.push('first'));
  adapter.subscribe('ORDER_CHECKOUT', () => received.push('second'));

  assert.deepEqual(
    clients.map(({ connected }) => connected),
    [true, true],
  );
  const listeners = clients.flatMap((client) => client.listeners);
  assert.equal(listeners.length, 1);
  listeners[0](JSON.stringify({ payload: { order: { _id: 'order-id' } } }));
  assert.deepEqual(received, ['first', 'second']);
});

test('RedisEventEmitter neither rejects nor throws when Redis fails or sends a malformed event', async () => {
  const { clients, createRedisClient } = fakeRedis(() =>
    Promise.reject(new Error('Socket closed unexpectedly')),
  );
  const adapter = RedisEventEmitter(createRedisClient);
  adapter.subscribe('ORDER_CHECKOUT', () => undefined);

  await assert.doesNotReject(async () => adapter.publish('ORDER_CHECKOUT', { payload: {} }));
  assert.doesNotThrow(() => clients.flatMap((client) => client.listeners)[0]('not json'));

  await adapter.shutdown?.();
  assert.deepEqual(
    clients.map(({ connected }) => connected),
    [false, false],
  );
});
