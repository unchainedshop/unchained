[![npm version](https://img.shields.io/npm/v/@unchainedshop/cache.svg)](https://npmjs.com/package/@unchainedshop/cache)
[![License: EUPL-1.2](https://img.shields.io/badge/License-EUPL--1.2-blue.svg)](https://opensource.org/licenses/EUPL-1.2)

# @unchainedshop/cache

Cache layer of the Unchained Engine. The engine's expiring caches go through `cached()`, which keeps its values in the memory of each engine instance. With Redis, an invalidation on one instance also drops the value on all other instances. The product id stores of filters and assortments are not caches in this sense; they stay in MongoDB, replaceable through their module options.

## Installation

```bash
npm install @unchainedshop/cache
```

## Usage

```typescript
import { cached } from '@unchainedshop/cache';

const allProviders = cached('payment-providers', () => PaymentProviders.find().toArray());

await allProviders(); // loads and caches
await allProviders.invalidate(); // after a change
```

Concurrent calls share one load, resolved `null` is cached, rejections are not. `ttl` defaults to one minute in production and to no caching otherwise. With `cacheKey: (...args) => string` a cache keeps one entry per key and `invalidate(...args)` drops that entry. Every caller gets the cached value itself, so callers must not change it.

| Export | Description |
|--------|-------------|
| `cached(name, fn, { ttl?, cacheKey? })` | Caches the results of `fn` for `ttl` milliseconds |
| `setCacheInvalidation(adapter)` / `getCacheInvalidation()` | How invalidations reach the other instances; without an adapter they stay on the instance |
| `createRedisInvalidation(options)` from `@unchainedshop/cache/redis` | Invalidations through Redis pub/sub |
| `CacheInvalidation` | Interface for custom adapters: `publish(key)`, `subscribe({ drop, dropAll })`, optional `shutdown` |

## What the engine caches

The payment, delivery and warehousing provider lists, the language, country and currency lists, the product ids of each filter and the FIDO metadata of WebAuthn authenticators. Running more than one instance requires Redis: without it, a change on one instance would only reach the others when their entry expires.

## Redis

```bash
npm install @redis/client
```

```typescript
import { setCacheInvalidation } from '@unchainedshop/cache';
import { createRedisInvalidation } from '@unchainedshop/cache/redis';

setCacheInvalidation(createRedisInvalidation());
await startPlatform({ ... });
```

`invalidate()` publishes the key on a channel and every instance drops its value. Values never leave the process, so reads stay as fast as without Redis and cached values need not be JSON. Without a `client`, the adapter connects to `REDIS_HOST` (default `localhost`) and `REDIS_PORT` (`6379`).

| Option | Default | Description |
|--------|---------|-------------|
| `client` | from the variables above | A `@redis/client` client, sentinel or cluster, connected or not; the adapter subscribes through `client.duplicate()` |
| `channel` | `unchained:cache` | Pub/sub channel of the invalidations |
| `timeout` | `250` | Milliseconds after which a publish counts as failed |

`startPlatform` closes both connections on shutdown.

## High availability

1. **Run Redis with automatic failover**: a primary with replicas watched by Redis Sentinel, a Redis Cluster, or a managed Redis with failover through its primary endpoint. Pass the matching client:

   ```typescript
   import { createSentinel } from '@redis/client';

   setCacheInvalidation(
     createRedisInvalidation({
       client: createSentinel({
         name: 'unchained',
         sentinelRootNodes: [
           { host: 'sentinel-1', port: 26379 },
           { host: 'sentinel-2', port: 26379 },
           { host: 'sentinel-3', port: 26379 },
         ],
       }),
     }),
   );
   ```

   `createCluster({ rootNodes })` works the same way. For TLS and ACL users pass `createClient({ url: 'rediss://user:password@redis.example:6380' })`.

2. **Give every environment (staging, a second shop) its own `channel` or its own Redis**: pub/sub ignores the database number, so instances on the same channel drop each other's values.

3. **Redis only carries invalidations.** Nothing is stored in Redis, so it needs no persistence, memory limit or eviction policy for the cache.

Limits:

- An invalidation published while Redis is unreachable does not reach the other instances; they keep their value until it expires. A failed publish is logged as a warning.
- When the subscription of an instance connects again, the instance drops all its cached values, since it may have missed invalidations in between.

## License

EUPL-1.2
