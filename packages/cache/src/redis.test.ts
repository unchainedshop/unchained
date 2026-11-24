import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createRedisCache, type RedisCacheClient } from './redis.ts';

const createFakeClient = (overrides: Partial<RedisCacheClient> = {}) => {
  const values = new Map<string, string>();
  const setOptions: unknown[] = [];
  const client: RedisCacheClient = {
    isOpen: true,
    isReady: true,
    connect: async () => undefined,
    destroy: () => undefined,
    on: () => undefined,
    get: async (key) => values.get(key) ?? null,
    set: async (key, value, options) => {
      setOptions.push(options);
      values.set(key, value);
    },
    del: async (key) => values.delete(key),
    ...overrides,
  };
  return { client, values, setOptions };
};

describe('createRedisCache', () => {
  it('stores JSON under the key prefix with a PX expiry and returns dates as dates', async () => {
    const { client, values, setOptions } = createFakeClient();
    const cache = createRedisCache({ client, keyPrefix: 'shop:' });
    const provider = { _id: 'p1', created: new Date('2026-01-01T00:00:00Z'), deleted: null };

    await cache.set('payment-providers', { value: [provider] }, 60000);

    assert.deepStrictEqual(JSON.parse(values.get('shop:payment-providers')!), {
      value: [{ _id: 'p1', created: { $date: '2026-01-01T00:00:00.000Z' }, deleted: null }],
    });
    assert.deepStrictEqual(setOptions, [{ expiration: { type: 'PX', value: 60000 } }]);
    assert.deepStrictEqual(await cache.get('payment-providers'), { value: [provider] });

    await cache.delete('payment-providers');
    assert.strictEqual(await cache.get('payment-providers'), undefined);
  });

  it('refuses commands while the client is not ready', async () => {
    const { client } = createFakeClient({ isReady: false });
    const cache = createRedisCache({ client });

    await assert.rejects(cache.get('payment-providers'), /not connected/);
  });

  it('gives up on a command that gets no answer within the timeout', async () => {
    const { client } = createFakeClient({ get: () => new Promise(() => undefined) });
    const cache = createRedisCache({ client, timeout: 10 });

    await assert.rejects(cache.get('payment-providers'), /within 10 ms/);
  });
});
