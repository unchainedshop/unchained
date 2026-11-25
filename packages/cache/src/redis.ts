import { createClient } from '@redis/client';
import { createLogger } from '@unchainedshop/logger';
import type { CacheAdapter } from './cache-index.ts';

const logger = createLogger('unchained:cache');

export interface RedisCacheClient {
  isOpen: boolean;
  isReady: boolean;
  connect: () => Promise<unknown>;
  destroy: () => unknown;
  on: (event: 'ready' | 'node-ready' | 'error', listener: (error?: Error) => void) => unknown;
  publish: (channel: string, message: string) => Promise<unknown>;
  subscribe: (channel: string, listener: (message: string) => void) => Promise<unknown>;
  hGet: (key: string, field: string) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
  eval: (script: string, options: { keys: string[]; arguments: string[] }) => Promise<unknown>;
  duplicate: () => RedisCacheClient;
}

const SET_UNLESS_NEWER_OR_EQUAL = `
local generation = redis.call('HGET', KEYS[1], 'generation')
if generation and tonumber(generation) > tonumber(ARGV[1]) then return 0 end
if redis.call('HGET', KEYS[1], 'value') == ARGV[2] then return 0 end
redis.call('HSET', KEYS[1], 'generation', ARGV[1], 'value', ARGV[2])
return 1
`;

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
  const subscriber = client.duplicate();
  const channel = `${keyPrefix}invalidations`;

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
      const json = await command(() => client.hGet(keyPrefix + key, 'value'));
      return typeof json === 'string' ? json : undefined;
    },
    set: async (key, json, generation) => {
      const written = await command(() =>
        client.eval(SET_UNLESS_NEWER_OR_EQUAL, {
          keys: [keyPrefix + key],
          arguments: [String(generation), json],
        }),
      );
      return written === 1;
    },
    delete: async (key) => {
      await command(() => client.del(keyPrefix + key));
    },
    shutdown: async () => {
      if (subscriber.isOpen) await subscriber.destroy();
      if (client.isOpen) await client.destroy();
    },
  };
};
