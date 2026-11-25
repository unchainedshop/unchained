import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { cached, getCacheInvalidation, setCacheInvalidation } from './cache-index.ts';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('cached', () => {
  it('shares one invocation between concurrent callers', async () => {
    let calls = 0;
    const counter = cached(
      'concurrent',
      async () => {
        calls += 1;
        await tick();
        return calls;
      },
      { ttl: 1000 },
    );

    assert.deepStrictEqual(await Promise.all([counter(), counter()]), [1, 1]);
    assert.strictEqual(calls, 1);
  });

  it('stores nothing outside production unless given a ttl, but still shares concurrent calls', async () => {
    let calls = 0;
    const counter = cached('default-ttl', async () => {
      calls += 1;
      await tick();
      return calls;
    });

    assert.deepStrictEqual(await Promise.all([counter(), counter()]), [1, 1]);
    assert.strictEqual(await counter(), 2);
  });

  it('returns the cached value itself', async () => {
    const value = { providers: [] };
    const same = cached('same-value', async () => value, { ttl: 1000 });

    assert.strictEqual(await same(), value);
    assert.strictEqual(await same(), value);
  });

  it('caches resolved null values', async () => {
    let calls = 0;
    const nothing = cached(
      'null',
      async () => {
        calls += 1;
        return null;
      },
      { ttl: 1000 },
    );

    assert.strictEqual(await nothing(), null);
    assert.strictEqual(await nothing(), null);
    assert.strictEqual(calls, 1);
  });

  it('expires entries after the ttl', async () => {
    let calls = 0;
    const counter = cached(
      'ttl',
      async () => {
        calls += 1;
        return calls;
      },
      { ttl: 5 },
    );

    assert.strictEqual(await counter(), 1);
    await sleep(10);
    assert.strictEqual(await counter(), 2);
  });

  it('retries after a rejection instead of caching the failure', async () => {
    let calls = 0;
    const flaky = cached(
      'flaky',
      async () => {
        calls += 1;
        if (calls === 1) throw new Error('boom');
        return calls;
      },
      { ttl: 1000 },
    );

    await assert.rejects(flaky(), /boom/);
    assert.strictEqual(await flaky(), 2);
  });

  it('keys entries via cacheKey and invalidates one key', async () => {
    let calls = 0;
    const byId = cached(
      'by-id',
      async (id: string, suffix = '') => {
        calls += 1;
        return `${id}${suffix}:${calls}`;
      },
      { ttl: 1000, cacheKey: (id) => id },
    );

    assert.strictEqual(await byId('a'), 'a:1');
    assert.strictEqual(await byId('a', '-ignored'), 'a:1');
    assert.strictEqual(await byId('b'), 'b:2');

    await byId.invalidate('a');
    assert.strictEqual(await byId('a'), 'a:3');
    assert.strictEqual(await byId('b'), 'b:2');
  });

  it('counts the ttl from settlement, sharing a call that outlives it', async () => {
    let release: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const slow = cached(
      'slow',
      async () => {
        calls += 1;
        await gate;
        return calls;
      },
      { ttl: 20 },
    );

    const first = slow();
    await sleep(40);
    const second = slow();
    release!();
    assert.strictEqual(await first, 1);
    assert.strictEqual(await second, 1);
    assert.strictEqual(await slow(), 1);
    assert.strictEqual(calls, 1);
  });

  it('does not cache a call that was in flight while invalidated', async () => {
    let release: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started: () => void;
    const hasStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    let version = 1;
    const readVersion = cached(
      'invalidated-in-flight',
      async () => {
        const seen = version;
        if (seen === 1) {
          started!();
          await gate;
        }
        return seen;
      },
      { ttl: 1000 },
    );

    const stale = readVersion();
    await hasStarted;
    version = 2;
    await readVersion.invalidate();
    assert.strictEqual(await readVersion(), 2);
    release!();
    assert.strictEqual(await stale, 1);
    assert.strictEqual(await readVersion(), 2);
  });

  it('a slow failure does not drop a newer call that is still in flight', async () => {
    let rejectFirst: (reason: Error) => void;
    const first = new Promise<number>((_resolve, reject) => {
      rejectFirst = reject;
    });
    first.catch(() => undefined);
    let releaseSecond: () => void;
    const second = new Promise<number>((resolve) => {
      releaseSecond = () => resolve(2);
    });
    let calls = 0;
    const refreshed = cached(
      'refresh',
      async () => {
        calls += 1;
        return calls === 1 ? first : second;
      },
      { ttl: 1000 },
    );

    refreshed().catch(() => undefined);
    await tick();
    await refreshed.invalidate();
    const newer = refreshed();
    await tick();
    rejectFirst!(new Error('slow failure'));
    await tick();
    const joined = refreshed();
    releaseSecond!();
    assert.deepStrictEqual(await Promise.all([newer, joined]), [2, 2]);
    assert.strictEqual(calls, 2);
  });

  describe('with an invalidation adapter', () => {
    let published: string[];
    let local: { drop: (key: string) => void; dropAll: () => void };
    let publish: (key: string) => Promise<void>;

    beforeEach((t) => {
      const previous = getCacheInvalidation();
      t.after(() => setCacheInvalidation(previous));
      published = [];
      publish = async (key) => {
        published.push(key);
      };
      setCacheInvalidation({
        publish: (key) => publish(key),
        subscribe: (handlers) => {
          local = handlers;
        },
      });
    });

    it('publishes invalidated keys and drops the keys other instances invalidate', async () => {
      let calls = 0;
      const byId = cached(
        'remote',
        async (id: string) => {
          calls += 1;
          return `${id}:${calls}`;
        },
        { ttl: 1000, cacheKey: (id) => id },
      );

      assert.strictEqual(await byId('a'), 'a:1');
      await byId.invalidate('a');
      assert.deepStrictEqual(published, ['remote:a']);
      assert.strictEqual(await byId('a'), 'a:2');

      local.drop('remote:a');
      assert.strictEqual(await byId('a'), 'a:3');

      local.dropAll();
      assert.strictEqual(await byId('a'), 'a:4');
    });

    it('does not cache a load that another instance invalidated while it ran', async () => {
      let release: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let started: () => void;
      const hasStarted = new Promise<void>((resolve) => {
        started = resolve;
      });
      let version = 'old';
      const providers = cached(
        'remote-race',
        async () => {
          const seen = version;
          started!();
          await gate;
          return seen;
        },
        { ttl: 1000 },
      );

      const stale = providers();
      await hasStarted;
      version = 'new';
      local.drop('remote-race');
      release!();
      assert.strictEqual(await stale, 'old');
      assert.strictEqual(await providers(), 'new');
    });

    it('drops the local value even when publishing fails', async () => {
      publish = async () => {
        throw new Error('down');
      };
      let calls = 0;
      const counter = cached(
        'remote-down',
        async () => {
          calls += 1;
          return calls;
        },
        { ttl: 1000 },
      );

      assert.strictEqual(await counter(), 1);
      await counter.invalidate();
      assert.strictEqual(await counter(), 2);
    });
  });
});
