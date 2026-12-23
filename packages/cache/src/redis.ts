import { createClient } from '@redis/client';
import { createLogger } from '@unchainedshop/logger';
import type { CacheAdapter } from './cache-index.ts';

const logger = createLogger('unchained:cache');

export interface RedisCacheClient {
  options?: { database?: number };
  isOpen: boolean;
  isReady: boolean;
  connect: () => Promise<unknown>;
  destroy: () => unknown;
  on: (event: 'ready' | 'node-ready' | 'error', listener: (error?: Error) => void) => unknown;
  publish: (channel: string, message: string) => Promise<unknown>;
  subscribe: (channel: string, listener: (message: string) => void) => Promise<unknown>;
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: string, options: { condition?: 'NX'; GET?: boolean }) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
  duplicate: () => RedisCacheClient;
}

const createDefaultClient = (): RedisCacheClient =>
  createClient(
    process.env.REDIS_URL
      ? { url: process.env.REDIS_URL }
      : {
          url: `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
          database: parseInt(process.env.REDIS_DB || '0', 10),
        },
  );

export const createRedisCache = ({
  client = createDefaultClient(),
  prefix = process.env.REDIS_PREFIX ?? 'unchained:',
  timeout = 250,
}: { client?: RedisCacheClient; prefix?: string; timeout?: number } = {}): CacheAdapter => {
  const subscriber = client.duplicate();
  const channel = `${prefix}${client.options?.database ?? 0}:invalidations`;

  let isFailing = false;
  const reportFailure = (error?: Error) => {
    if (!isFailing) logger.warn(`Redis cache unavailable: ${error?.message}`);
    isFailing = true;
  };
  client.on('error', reportFailure);
  subscriber.on('error', reportFailure);
  client.on('ready', () => {
    isFailing = false;
  });

  const connect = async (redis: RedisCacheClient) => {
    try {
      await redis.connect();
    } catch {
      /**/
    }
  };

  const listen = async (drop: (key: string) => void) => {
    try {
      await subscriber.subscribe(channel, drop);
    } catch (error) {
      reportFailure(error);
    }
  };

  const command = async <T>(run: () => Promise<T>): Promise<T> => {
    if (!client.isReady) throw new Error('Redis is not connected');
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        run(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            const error = new Error(`Redis did not answer within ${timeout} ms`);
            reportFailure(error);
            reject(error);
          }, timeout);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    subscribe: ({ drop, dropAll }) => {
      const connected = () => {
        isFailing = false;
        dropAll();
        logger.info('Redis cache connected');
      };
      subscriber.on('ready', connected);
      subscriber.on('node-ready', connected);
      if (!client.isOpen) connect(client);
      if (!subscriber.isOpen) connect(subscriber);
      listen(drop);
    },
    publish: async (key) => {
      await command(() => client.publish(channel, key));
    },
    get: async (key) => {
      const json = await command(() => client.get(prefix + key));
      return typeof json === 'string' ? json : undefined;
    },
    set: async (key, json, { ifMissing } = {}) => {
      if (ifMissing) {
        return (await command(() => client.set(prefix + key, json, { condition: 'NX' }))) === 'OK';
      }
      return (await command(() => client.set(prefix + key, json, { GET: true }))) !== json;
    },
    delete: async (key) => {
      await command(() => client.del(prefix + key));
    },
    shutdown: async () => {
      if (subscriber.isOpen) await subscriber.destroy();
      if (client.isOpen) await client.destroy();
    },
  };
};
