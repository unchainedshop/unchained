import { createClient } from '@redis/client';
import { createLogger } from '@unchainedshop/logger';
import type { CacheAdapter } from './cache-index.ts';

const logger = createLogger('unchained:cache');

export interface RedisCacheClient {
  isOpen: boolean;
  isReady: boolean;
  connect: () => Promise<unknown>;
  destroy: () => unknown;
  on: (event: 'ready' | 'error', listener: (error?: Error) => void) => unknown;
  get: (key: string) => Promise<unknown>;
  set: (
    key: string,
    value: string,
    options: { expiration: { type: 'PX'; value: number } },
  ) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
}

const toJSON = (value: unknown) =>
  JSON.stringify(value, function keepDates(this: Record<string, unknown>, key, json) {
    const original = this[key];
    return original instanceof Date ? { $date: original.toISOString() } : json;
  });

const fromJSON = (text: string) =>
  JSON.parse(text, (key, json) =>
    typeof json?.$date === 'string' && Object.keys(json).length === 1 ? new Date(json.$date) : json,
  );

const createDefaultClient = (): RedisCacheClient =>
  createClient({
    url: `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
    database: parseInt(process.env.REDIS_DB || '0', 10),
  });

export const createRedisCache = ({
  client = createDefaultClient(),
  keyPrefix = 'unchained:',
  timeout = 250,
}: { client?: RedisCacheClient; keyPrefix?: string; timeout?: number } = {}): CacheAdapter => {
  let isFailing = false;
  client.on('ready', () => {
    isFailing = false;
    logger.info('Redis cache connected');
  });
  client.on('error', (error) => {
    if (!isFailing) logger.warn(`Redis cache unavailable, reading from the database: ${error?.message}`);
    isFailing = true;
  });

  const connect = async () => {
    try {
      await client.connect();
    } catch {
      /**/
    }
  };
  if (!client.isOpen) connect();

  const command = async <T>(run: () => Promise<T>): Promise<T> => {
    if (!client.isReady) throw new Error('Redis cache is not connected');
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        run(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Redis did not answer within ${timeout} ms`)),
            timeout,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    get: async (key) => {
      const json = await command(() => client.get(keyPrefix + key));
      return typeof json === 'string' ? fromJSON(json) : undefined;
    },
    set: async (key, value, ttl) => {
      await command(() =>
        client.set(keyPrefix + key, toJSON(value), { expiration: { type: 'PX', value: ttl } }),
      );
    },
    delete: async (key) => {
      await command(() => client.del(keyPrefix + key));
    },
    shutdown: async () => {
      if (client.isOpen) await client.destroy();
    },
  };
};
