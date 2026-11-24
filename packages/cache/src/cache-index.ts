import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:cache');

export interface CacheAdapter {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown, ttl: number) => Promise<void>;
  delete: (key: string) => Promise<void>;
  shutdown?: () => Promise<void>;
}

export const createMemoryCache = (): CacheAdapter => {
  const entries = new Map<string, { value: unknown; expires: number }>();
  return {
    get: async (key) => {
      const entry = entries.get(key);
      return entry && entry.expires > Date.now() ? entry.value : undefined;
    },
    set: async (key, value, ttl) => {
      const now = Date.now();
      for (const [expiredKey, entry] of entries) {
        if (entry.expires <= now) entries.delete(expiredKey);
      }
      entries.set(key, { value, expires: now + ttl });
    },
    delete: async (key) => {
      entries.delete(key);
    },
  };
};

const noCache: CacheAdapter = {
  get: async () => undefined,
  set: async () => undefined,
  delete: async () => undefined,
};

let sharedAdapter = createMemoryCache();

export const setCacheAdapter = (adapter: CacheAdapter) => {
  sharedAdapter = adapter;
};

export const getCacheAdapter = () => sharedAdapter;

export const cached = <A extends unknown[], R>(
  name: string,
  fn: (...args: A) => Promise<R>,
  {
    ttl = process.env.NODE_ENV === 'production' ? 60_000 : 0,
    cacheKey,
    adapter,
  }: { ttl?: number; cacheKey?: (...args: A) => string; adapter?: CacheAdapter } = {},
) => {
  const loading = new Map<string, Promise<R>>();
  const keyOf = (args: A) => (cacheKey ? `${name}:${cacheKey(...args)}` : name);

  const withAdapter = async <T>(
    key: string,
    run: (store: CacheAdapter) => Promise<T>,
    level: 'debug' | 'warn' = 'debug',
  ) => {
    try {
      return await run(ttl ? (adapter ?? sharedAdapter) : noCache);
    } catch (error) {
      logger[level](`Cache adapter failed on ${key}: ${error.message}`);
      return undefined;
    }
  };

  const memoized = (...args: A) => {
    const key = keyOf(args);
    const pending = loading.get(key);
    if (pending) return pending;

    const isCurrent = () => loading.get(key) === promise;
    const promise = (async () => {
      try {
        const hit = (await withAdapter(key, (store) => store.get(key))) as { value: R } | undefined;
        if (hit) return hit.value;
        const value = await fn(...args);
        if (isCurrent()) withAdapter(key, (store) => store.set(key, { value }, ttl));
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
    loading.delete(key);
    await withAdapter(key, (store) => store.delete(key), 'warn');
  };

  return Object.assign(memoized, { invalidate });
};
