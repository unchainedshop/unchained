import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { cached, createMemoryCache, getCacheAdapter, setCacheAdapter, stored } from './cache-index.ts';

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

  it('retries after a synchronous throw', async () => {
    let calls = 0;
    const flaky = cached(
      'sync-flaky',
      (): Promise<number> => {
        calls += 1;
        if (calls === 1) throw new Error('boom');
        return Promise.resolve(calls);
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

  describe('with an adapter shared by several instances', () => {
    let published: string[];
    let local: { drop: (key: string) => void; dropAll: () => void };
    let publish: (key: string) => Promise<void>;

    beforeEach((t) => {
      const previous = getCacheAdapter();
      t.after(() => setCacheAdapter(previous));
      published = [];
      publish = async (key) => {
        published.push(key);
      };
      setCacheAdapter({
        ...createMemoryCache(),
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

describe('stored', () => {
  it('keeps JSON copies until they are deleted', async () => {
    const memberships = stored<{ ids: string[] }>('stored-copies');
    const value = { ids: ['a', 'b'] };

    assert.strictEqual(await memberships.get('f1'), undefined);
    assert.strictEqual(await memberships.set('f1', value), true);
    const read = await memberships.get('f1');
    assert.deepStrictEqual(read, value);
    assert.notStrictEqual(read, value);

    await memberships.delete('f1');
    assert.strictEqual(await memberships.get('f1'), undefined);
  });

  it('hands out the same copy while it is cached in the process', async () => {
    const memberships = stored<string[]>('stored-near', { ttl: 1000 });
    await memberships.set('f1', ['a']);

    assert.strictEqual(await memberships.get('f1'), await memberships.get('f1'));
  });

  it('reports whether a write changed the value', async () => {
    const memberships = stored<string[]>('stored-changes');

    assert.strictEqual(await memberships.set('f1', ['a']), true);
    assert.strictEqual(await memberships.set('f1', ['a']), false);
    assert.strictEqual(await memberships.set('f1', ['b']), true);
    assert.deepStrictEqual(await memberships.get('f1'), ['b']);
  });

  it('keeps a value written while a missing one was built', async () => {
    const memberships = stored<string[]>('stored-overtaken-build');

    const built = await memberships.get('f1', async () => {
      await memberships.set('f1', ['changed']);
      return ['built before the change'];
    });

    assert.deepStrictEqual(built, ['built before the change']);
    assert.deepStrictEqual(await memberships.get('f1'), ['changed']);
  });

  it('builds a missing value once for concurrent readers and stores it', async () => {
    const memberships = stored<string[]>('stored-build');
    let builds = 0;
    const build = async () => {
      builds += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
      return ['built'];
    };

    assert.deepStrictEqual(
      await Promise.all([memberships.get('f1', build), memberships.get('f1', build)]),
      [['built'], ['built']],
    );
    assert.strictEqual(builds, 1);
    assert.deepStrictEqual(await memberships.get('f1'), ['built']);
  });

  it('builds again after a build that throws synchronously', async () => {
    const memberships = stored<string[]>('stored-sync-throw');
    const failing = (): Promise<string[]> => {
      throw new Error('boom');
    };

    await assert.rejects(memberships.get('f1', failing), /boom/);
    assert.deepStrictEqual(await memberships.get('f1', async () => ['built']), ['built']);
  });

  it('builds the value when the adapter cannot be read', async (t) => {
    const previous = getCacheAdapter();
    t.after(() => setCacheAdapter(previous));
    setCacheAdapter({
      ...createMemoryCache(),
      get: async () => {
        throw new Error('down');
      },
    });
    const memberships = stored<string[]>('stored-down');

    assert.deepStrictEqual(await memberships.get('f1', async () => ['live']), ['live']);
    assert.strictEqual(await memberships.get('f1'), undefined);
  });

  it('does not fail the caller when the adapter cannot store or delete', async (t) => {
    const previous = getCacheAdapter();
    t.after(() => setCacheAdapter(previous));
    setCacheAdapter({
      ...createMemoryCache(),
      set: async () => {
        throw new Error('down');
      },
      delete: async () => {
        throw new Error('down');
      },
    });
    const memberships = stored<string[]>('stored-write-down');

    assert.strictEqual(await memberships.set('f1', ['a']), false);
    await memberships.delete('f1');
  });

  it('drops the cached copy on every instance when a value is written or deleted', async (t) => {
    const previous = getCacheAdapter();
    t.after(() => setCacheAdapter(previous));
    const published: string[] = [];
    setCacheAdapter({
      ...createMemoryCache(),
      publish: async (key) => {
        published.push(key);
      },
    });
    const memberships = stored<string[]>('stored-published');

    await memberships.set('f1', ['a']);
    await memberships.set('f1', ['a']);
    await memberships.delete('f1');
    assert.deepStrictEqual(published, ['stored-published:f1', 'stored-published:f1']);
  });
});
