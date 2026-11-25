import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:cache');

export interface CacheAdapter {
  publish: (key: string) => Promise<void>;
  subscribe: (local: { drop: (key: string) => void; dropAll: () => void }) => void;
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, json: string, generation: number) => Promise<boolean>;
  delete: (key: string) => Promise<void>;
  shutdown?: () => Promise<void>;
}

export const createMemoryCache = (): CacheAdapter => {
  const values = new Map<string, { json: string; generation: number }>();
  return {
    publish: async () => undefined,
    subscribe: () => undefined,
    get: async (key) => values.get(key)?.json,
    set: async (key, json, generation) => {
      const current = values.get(key);
      if (current && (current.generation > generation || current.json === json)) return false;
      values.set(key, { json, generation });
      return true;
    },
    delete: async (key) => {
      values.delete(key);
    },
  };
};

const caches = new Set<{ drop: (key: string) => void; dropAll: () => void }>();

let adapter: CacheAdapter;

export const setCacheAdapter = (cacheAdapter: CacheAdapter) => {
  adapter = cacheAdapter;
  adapter.subscribe({
    drop: (key) => caches.forEach((cache) => cache.drop(key)),
    dropAll: () => caches.forEach((cache) => cache.dropAll()),
  });
};

export const getCacheAdapter = () => adapter;

setCacheAdapter(createMemoryCache());

export const cached = <A extends unknown[], R>(
  name: string,
  fn: (...args: A) => Promise<R>,
  {
    ttl = process.env.NODE_ENV === 'production' ? 60_000 : 0,
    cacheKey,
  }: { ttl?: number; cacheKey?: (...args: A) => string } = {},
) => {
  const entries = new Map<string, { value: R; expires: number }>();
  const loading = new Map<string, Promise<R>>();
  const keyOf = (args: A) => (cacheKey ? `${name}:${cacheKey(...args)}` : name);

  const drop = (key: string) => {
    entries.delete(key);
    loading.delete(key);
  };
  caches.add({
    drop,
    dropAll: () => {
      entries.clear();
      loading.clear();
    },
  });

  const cachedFn = (...args: A): Promise<R> => {
    const key = keyOf(args);
    const entry = entries.get(key);
    if (entry && entry.expires > Date.now()) return Promise.resolve(entry.value);
    const pending = loading.get(key);
    if (pending) return pending;

    const isCurrent = () => loading.get(key) === promise;
    const promise = (async () => {
      try {
        const value = await fn(...args);
        if (ttl && isCurrent()) {
          const now = Date.now();
          for (const [expiredKey, expired] of entries) {
            if (expired.expires <= now) entries.delete(expiredKey);
          }
          entries.set(key, { value, expires: now + ttl });
        }
        return value;
      } finally {
        if (isCurrent()) loading.delete(key);
      }
    })();
    loading.set(key, promise);
    return promise;
  };

  const invalidate = async (...args: A) => {
    const key = keyOf(args);
    drop(key);
    try {
      await adapter.publish(key);
    } catch (error) {
      logger.warn(`Invalidation of ${key} did not reach the other instances: ${error.message}`);
    }
  };

  return Object.assign(cachedFn, { invalidate });
};

export const stored = <V>(
  name: string,
  { ttl = process.env.NODE_ENV === 'production' ? 60_000 : 0 }: { ttl?: number } = {},
) => {
  const keyOf = (id: string) => `${name}:${id}`;
  const read = cached(
    name,
    async (id: string): Promise<V | undefined> => {
      const json = await adapter.get(keyOf(id));
      return json === undefined ? undefined : JSON.parse(json);
    },
    { ttl, cacheKey: (id) => id },
  );
  const building = new Map<string, Promise<V>>();

  const set = async (id: string, value: V, generation = 0) => {
    const written = await adapter.set(keyOf(id), JSON.stringify(value), generation);
    if (written) await read.invalidate(id);
    return written;
  };

  const rebuild = (id: string, build: () => Promise<{ value: V; generation?: number }>) => {
    const pending = building.get(id);
    if (pending) return pending;
    const promise = (async () => {
      try {
        const { value, generation } = await build();
        try {
          await set(id, value, generation);
        } catch (error) {
          logger.debug(`Could not store ${keyOf(id)}: ${error.message}`);
        }
        return value;
      } finally {
        building.delete(id);
      }
    })();
    building.set(id, promise);
    return promise;
  };

  return {
    get: async (id: string, build?: () => Promise<{ value: V; generation?: number }>) => {
      try {
        const value = await read(id);
        if (value !== undefined || !build) return value;
      } catch (error) {
        logger.debug(`Could not read ${keyOf(id)}: ${error.message}`);
        if (!build) return undefined;
      }
      return rebuild(id, build);
    },
    set,
    delete: async (id: string) => {
      await adapter.delete(keyOf(id));
      await read.invalidate(id);
    },
  };
};
