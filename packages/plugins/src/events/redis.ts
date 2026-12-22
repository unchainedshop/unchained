/**
 * Redis Event Emitter Adapter
 *
 * NOTE: This file uses a different pattern than the plugin architecture.
 * Events adapters implement the EmitAdapter interface and are registered
 * explicitly via setEmitAdapter() instead of the standard IPlugin pattern:
 *
 *   import { setEmitAdapter } from '@unchainedshop/events';
 *   import { RedisEventEmitter } from '@unchainedshop/plugins/events/redis';
 *   setEmitAdapter(RedisEventEmitter());
 */
import { createClient } from '@redis/client';
import type { EmitAdapter } from '@unchainedshop/events';
import { createLogger } from '@unchainedshop/logger';

const logger = createLogger('unchained:redis');

const { REDIS_PORT = '6379', REDIS_HOST, REDIS_DB = '0' } = process.env;

export const RedisEventEmitter = (createRedisClient = createClient): EmitAdapter => {
  const subscribers = new Map<string, Set<Parameters<EmitAdapter['subscribe']>[1]>>();
  const redisPublisher = createRedisClient({
    url: `redis://${REDIS_HOST}:${REDIS_PORT}`,
    database: parseInt(REDIS_DB, 10),
  });

  const redisSubscriber = createRedisClient({
    url: `redis://${REDIS_HOST}:${REDIS_PORT}`,
    database: parseInt(REDIS_DB, 10),
  });

  let isFailing = false;
  const reportFailure = (error?: Error) => {
    if (!isFailing) logger.warn(`Redis events unavailable: ${error?.message}`);
    isFailing = true;
  };

  const connect = async (redis: typeof redisPublisher) => {
    redis.on('error', reportFailure);
    redis.on('ready', () => {
      isFailing = false;
    });
    try {
      await redis.connect();
    } catch (error) {
      reportFailure(error);
    }
  };
  connect(redisPublisher);
  connect(redisSubscriber);

  const listen = async (
    eventName: string,
    eventCallbacks: Set<Parameters<EmitAdapter['subscribe']>[1]>,
  ) => {
    try {
      await redisSubscriber.subscribe(eventName, (message) => {
        try {
          const payload = JSON.parse(message);
          eventCallbacks.forEach((eventCallback) => eventCallback(payload));
        } catch (error) {
          logger.warn(`Redis event ${eventName} failed: ${error.message}`);
        }
      });
    } catch (error) {
      reportFailure(error);
    }
  };

  return {
    publish: async (eventName, payload) => {
      if (!redisPublisher.isReady) return;
      try {
        await redisPublisher.publish(eventName, JSON.stringify(payload));
      } catch (error) {
        reportFailure(error);
      }
    },
    subscribe: (eventName, callback) => {
      let callbacks = subscribers.get(eventName);
      if (!callbacks) {
        callbacks = new Set();
        subscribers.set(eventName, callbacks);
        listen(eventName, callbacks);
      }
      callbacks.add(callback);
    },
    shutdown: () => {
      if (redisPublisher.isOpen) redisPublisher.destroy();
      if (redisSubscriber.isOpen) redisSubscriber.destroy();
    },
  };
};

export default RedisEventEmitter;
