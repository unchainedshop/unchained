import assert from 'node:assert/strict';
import test from 'node:test';
import { RedisEventEmitter, type RedisEventClient } from './redis.ts';

const fakeRedis = ({
  publish = () => Promise.resolve(0),
  database,
}: { publish?: RedisEventClient['publish']; database?: number } = {}) => {
  const clients: {
    connected: boolean;
    connects: number;
    listeners: ((message: string) => void)[];
    channels: string[];
  }[] = [];
  const published: string[] = [];
  const createFake = (): RedisEventClient => {
    const state = {
      connected: false,
      connects: 0,
      listeners: [] as ((message: string) => void)[],
      channels: [] as string[],
    };
    clients.push(state);
    return {
      options: database === undefined ? {} : { database },
      get isOpen() {
        return state.connected;
      },
      get isReady() {
        return state.connected;
      },
      on: () => undefined,
      connect: async () => {
        state.connected = true;
        state.connects += 1;
      },
      publish: (channel, message) => {
        published.push(channel);
        return publish(channel, message);
      },
      subscribe: async (channel, listener) => {
        state.channels.push(channel);
        state.listeners.push(listener);
      },
      destroy: () => {
        state.connected = false;
      },
      duplicate: createFake,
    };
  };
  return { clients, published, client: createFake() };
};

test('RedisEventEmitter connects and delivers an event to every subscriber', () => {
  const { clients, client } = fakeRedis();
  const adapter = RedisEventEmitter({ client });
  const received: string[] = [];

  adapter.subscribe('ORDER_CHECKOUT', () => received.push('first'));
  adapter.subscribe('ORDER_CHECKOUT', () => received.push('second'));

  assert.deepEqual(
    clients.map(({ connected }) => connected),
    [true, true],
  );
  const listeners = clients.flatMap((fake) => fake.listeners);
  assert.equal(listeners.length, 1);
  listeners[0](JSON.stringify({ payload: { order: { _id: 'order-id' } } }));
  assert.deepEqual(received, ['first', 'second']);
});

test('RedisEventEmitter connects only the clients that are not open', async () => {
  const { clients, client } = fakeRedis();
  await client.connect();
  RedisEventEmitter({ client });
  assert.deepEqual(
    clients.map(({ connects }) => connects),
    [1, 1],
  );
});

test('RedisEventEmitter channels carry the prefix and the database of the client', async () => {
  for (const [options, database, channel] of [
    [{}, undefined, 'unchained:0:ORDER_CHECKOUT'],
    [{ prefix: 'shop-a:' }, 2, 'shop-a:2:ORDER_CHECKOUT'],
  ] as const) {
    const { clients, published, client } = fakeRedis({ database });
    const adapter = RedisEventEmitter({ client, ...options });
    adapter.subscribe('ORDER_CHECKOUT', () => undefined);
    await adapter.publish('ORDER_CHECKOUT', { payload: {} });
    assert.deepEqual([clients.flatMap((fake) => fake.channels), published], [[channel], [channel]]);
  }
});

test('RedisEventEmitter neither rejects nor throws when Redis fails or sends a malformed event', async () => {
  const { clients, client } = fakeRedis({
    publish: () => Promise.reject(new Error('Socket closed unexpectedly')),
  });
  const adapter = RedisEventEmitter({ client });
  adapter.subscribe('ORDER_CHECKOUT', () => undefined);

  await assert.doesNotReject(async () => adapter.publish('ORDER_CHECKOUT', { payload: {} }));
  assert.doesNotThrow(() => clients.flatMap((fake) => fake.listeners)[0]('not json'));

  await adapter.shutdown?.();
  assert.deepEqual(
    clients.map(({ connected }) => connected),
    [false, false],
  );
});
