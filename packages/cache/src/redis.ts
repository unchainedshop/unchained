import { createClient } from '@redis/client';
import { createLogger } from '@unchainedshop/logger';
import type { CacheInvalidation } from './cache-index.ts';

const logger = createLogger('unchained:cache');

export interface RedisInvalidationClient {
  isOpen: boolean;
  isReady: boolean;
  connect: () => Promise<unknown>;
  destroy: () => unknown;
  on: (event: 'ready' | 'node-ready' | 'error', listener: (error?: Error) => void) => unknown;
  publish: (channel: string, message: string) => Promise<unknown>;
  subscribe: (channel: string, listener: (message: string) => void) => Promise<unknown>;
  duplicate: () => RedisInvalidationClient;
}

const createDefaultClient = (): RedisInvalidationClient =>
  createClient({
    url: `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
  });

export const createRedisInvalidation = ({
  client = createDefaultClient(),
  channel = 'unchained:cache',
  timeout = 250,
}: { client?: RedisInvalidationClient; channel?: string; timeout?: number } = {}): CacheInvalidation => {
  const subscriber = client.duplicate();

  let isFailing = false;
  const reportFailure = (error?: Error) => {
    if (!isFailing)
      logger.warn(`Redis unavailable, invalidations stay on this instance: ${error?.message}`);
    isFailing = true;
  };
  client.on('error', reportFailure);
  subscriber.on('error', reportFailure);
  client.on('ready', () => {
    isFailing = false;
  });

  const connect = async (redis: RedisInvalidationClient) => {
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

  return {
    subscribe: ({ drop, dropAll }) => {
      const connected = () => {
        isFailing = false;
        dropAll();
        logger.info('Redis cache invalidation connected');
      };
      subscriber.on('ready', connected);
      subscriber.on('node-ready', connected);
      if (!client.isOpen) connect(client);
      if (!subscriber.isOpen) connect(subscriber);
      listen(drop);
    },
    publish: async (key) => {
      if (!client.isReady) throw new Error('Redis is not connected');
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          client.publish(channel, key),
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
    },
    shutdown: async () => {
      if (subscriber.isOpen) await subscriber.destroy();
      if (client.isOpen) await client.destroy();
    },
  };
};
