import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:cache');

export interface CacheAdapter {
  publish: (key: string) => Promise<void>;
  subscribe: (local: { drop: (key: string) => void; dropAll: () => void }) => void;
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, json: string, options?: { ifMissing?: boolean }) => Promise<boolean>;
  delete: (key: string) => Promise<void>;
  shutdown?: () => Promise<void>;
}

export const createMemoryCache = (): CacheAdapter => {
  const values = new Map<string, string>();
  return {
    publish: async () => undefined,
    subscribe: () => undefined,
    get: async (key) => values.get(key),
    set: async (key, json, { ifMissing } = {}) => {
      const current = values.get(key);
      if (current === json || (ifMissing && current !== undefined)) return false;
      values.set(key, json);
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

const defaultAdapter = createMemoryCache();
setCacheAdapter(defaultAdapter);
export const isDefaultCacheAdapter = () => adapter === defaultAdapter;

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
        const value = await Promise.try(fn, ...args);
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

  const write = async (id: string, value: V, options?: { ifMissing?: boolean }) => {
    const changed = await adapter.set(keyOf(id), JSON.stringify(value), options);
    if (changed) await read.invalidate(id);
    return changed;
  };

  const rebuild = (id: string, build: () => Promise<V>) => {
    const pending = building.get(id);
    if (pending) return pending;
    const promise = (async () => {
      try {
        const value = await Promise.try(build);
        try {
          await write(id, value, { ifMissing: true });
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

  function get(id: string): Promise<V | undefined>;
  function get(id: string, build: () => Promise<V>): Promise<V>;
  async function get(id: string, build?: () => Promise<V>) {
    try {
      const value = await read(id);
      if (value !== undefined || !build) return value;
    } catch (error) {
      logger.debug(`Could not read ${keyOf(id)}: ${error.message}`);
      if (!build) return undefined;
    }
    return rebuild(id, build);
  }

  return {
    get,
    set: async (id: string, value: V) => {
      try {
        return await write(id, value);
      } catch (error) {
        logger.warn(`Could not store ${keyOf(id)}: ${error.message}`);
        return false;
      }
    },
    delete: async (id: string) => {
      try {
        await adapter.delete(keyOf(id));
      } catch (error) {
        logger.warn(`Could not delete ${keyOf(id)}: ${error.message}`);
      }
      await read.invalidate(id);
    },
  };
};
