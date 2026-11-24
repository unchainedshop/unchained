[![npm version](https://img.shields.io/npm/v/@unchainedshop/cache.svg)](https://npmjs.com/package/@unchainedshop/cache)
[![License: EUPL-1.2](https://img.shields.io/badge/License-EUPL--1.2-blue.svg)](https://opensource.org/licenses/EUPL-1.2)

# @unchainedshop/cache

Cache layer of the Unchained Engine. The engine's expiring caches go through `cached()`, which keeps its values in the configured adapter: in memory by default, or in Redis so that all engine instances share them. The product id stores of filters and assortments are not caches in this sense; they stay in MongoDB, replaceable through their module options.

## Installation

```bash
npm install @unchainedshop/cache
```

## Usage

```typescript
import { cached } from '@unchainedshop/cache';

const allProviders = cached('payment-providers', () => PaymentProviders.find().toArray());

await allProviders(); // loads and caches
await allProviders.invalidate(); // after a change, for every instance that shares the adapter
```

Concurrent calls in a process share one load, resolved `null` is cached, rejections are not. `ttl` defaults to one minute in production and to no caching otherwise. With `cacheKey: (...args) => string` a cache keeps one entry per key and `invalidate(...args)` drops that entry. The memory adapter returns the cached object itself and Redis a copy, so callers must not change cached values.

| Export | Description |
|--------|-------------|
| `cached(name, fn, { ttl?, cacheKey?, adapter? })` | Caches the results of `fn` for `ttl` milliseconds |
| `setCacheAdapter(adapter)` / `getCacheAdapter()` | The adapter of every cache without its own `adapter` |
| `createMemoryCache()` | In-memory adapter, the default |
| `createRedisCache(options)` from `@unchainedshop/cache/redis` | Redis adapter |
| `CacheAdapter` | Interface for custom adapters: `get`, `set(key, value, ttl)`, `delete`, optional `shutdown` |

## What the engine caches

The payment, delivery and warehousing provider lists use the configured adapter. The locale context, the filter product ids and the FIDO metadata of WebAuthn authenticators pass `adapter: createMemoryCache()` and stay in each process: an `Intl.Locale`, a `Map` and arrays that the filter director recognises by identity do not survive JSON. A cache can only be shared if its values are JSON, dates included.

## Redis

```bash
npm install @redis/client
```

```typescript
import { setCacheAdapter } from '@unchainedshop/cache';
import { createRedisCache } from '@unchainedshop/cache/redis';

setCacheAdapter(createRedisCache());
await startPlatform({ ... });
```

Without a `client`, the adapter connects to `REDIS_HOST` (default `localhost`), `REDIS_PORT` (`6379`) and `REDIS_DB` (`0`).

| Option | Default | Description |
|--------|---------|-------------|
| `client` | from the variables above | A `@redis/client` client, sentinel or cluster, connected or not |
| `keyPrefix` | `unchained:` | Prefix of all keys |
| `timeout` | `250` | Milliseconds after which a command counts as failed |

Values are stored as JSON, dates stay dates. `startPlatform` closes the connection on shutdown.

## High availability

1. **Run Redis with automatic failover**: a primary with replicas watched by Redis Sentinel, a Redis Cluster, or a managed Redis with failover through its primary endpoint. Pass the matching client:

   ```typescript
   import { createSentinel } from '@redis/client';

   setCacheAdapter(
     createRedisCache({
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

2. **Point every instance of an environment at the same Redis, database and `keyPrefix`**, and give every other environment (staging, a second shop) its own database or `keyPrefix`. Instances that share keys share their provider lists. If the environments also use the Redis event transport, give each its own Redis server: pub/sub ignores the database number.

3. **Redis is a cache, never the source of truth.** While Redis is unreachable or slower than `timeout`, the engine reads from MongoDB and skips the cache, and it uses Redis again as soon as Redis answers. Nothing needs to be persisted, so Redis can run without `appendonly` and snapshots.

4. **Give Redis a memory limit with an eviction policy.** Every key has a TTL, so `maxmemory-policy volatile-lru` works; use `allkeys-lru` if the Redis instance only serves the cache.

Limits:

- An invalidation that fails while Redis is unreachable, or that races a load on another instance, leaves the old value in Redis until its TTL expires; a failed invalidation is logged as a warning.
- While Redis accepts connections but does not answer, every cached read waits up to `timeout`.

## License

EUPL-1.2
