import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:cache');

export interface CacheInvalidation {
  publish: (key: string) => Promise<void>;
  subscribe: (local: { drop: (key: string) => void; dropAll: () => void }) => void;
  shutdown?: () => Promise<void>;
}

const caches = new Set<{ drop: (key: string) => void; dropAll: () => void }>();

let invalidation: CacheInvalidation | undefined;

export const setCacheInvalidation = (adapter?: CacheInvalidation) => {
  invalidation = adapter;
  adapter?.subscribe({
    drop: (key) => caches.forEach((cache) => cache.drop(key)),
    dropAll: () => caches.forEach((cache) => cache.dropAll()),
  });
};

export const getCacheInvalidation = () => invalidation;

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
      await invalidation?.publish(key);
    } catch (error) {
      logger.warn(`Invalidation of ${key} did not reach the other instances: ${error.message}`);
    }
  };

  return Object.assign(cachedFn, { invalidate });
};
