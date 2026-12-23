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

export interface RedisEventClient {
  options?: { database?: number };
  isOpen: boolean;
  isReady: boolean;
  connect: () => Promise<unknown>;
  destroy: () => unknown;
  on: (event: 'ready' | 'node-ready' | 'error', listener: (error?: Error) => void) => unknown;
  publish: (channel: string, message: string) => Promise<unknown>;
  subscribe: (channel: string, listener: (message: string) => void) => Promise<unknown>;
  duplicate: () => RedisEventClient;
}

const createDefaultClient = (): RedisEventClient =>
  createClient(
    process.env.REDIS_URL
      ? { url: process.env.REDIS_URL }
      : {
          url: `redis://${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}`,
          database: parseInt(process.env.REDIS_DB || '0', 10),
        },
  );

export const RedisEventEmitter = ({
  client = createDefaultClient(),
  prefix = process.env.REDIS_PREFIX ?? 'unchained:',
}: { client?: RedisEventClient; prefix?: string } = {}): EmitAdapter => {
  const subscribers = new Map<string, Set<Parameters<EmitAdapter['subscribe']>[1]>>();
  const redisPublisher = client;
  const redisSubscriber = client.duplicate();
  const channelPrefix = `${prefix}${client.options?.database ?? 0}:`;

  let isFailing = false;
  const reportFailure = (error?: Error) => {
    if (!isFailing) logger.warn(`Redis events unavailable: ${error?.message}`);
    isFailing = true;
  };
  const recovered = () => {
    isFailing = false;
  };

  const connect = async (redis: RedisEventClient) => {
    redis.on('error', reportFailure);
    redis.on('ready', recovered);
    redis.on('node-ready', recovered);
    if (redis.isOpen) return;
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
      await redisSubscriber.subscribe(channelPrefix + eventName, (message) => {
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
        await redisPublisher.publish(channelPrefix + eventName, JSON.stringify(payload));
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
