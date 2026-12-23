[![npm version](https://img.shields.io/npm/v/@unchainedshop/cache.svg)](https://npmjs.com/package/@unchainedshop/cache)
[![License: EUPL-1.2](https://img.shields.io/badge/License-EUPL--1.2-blue.svg)](https://opensource.org/licenses/EUPL-1.2)

# @unchainedshop/cache

Cache layer of the Unchained Engine. `cached()` keeps the results of a function in the memory of each engine instance. `stored()` keeps derived data, like the product ids of filters and assortments, in the cache adapter: in memory by default, in Redis when it is configured. With Redis, an invalidation on one instance also drops the value on all other instances. Running more than one instance requires Redis.

## Installation

```bash
npm install @unchainedshop/cache
```

## Usage

```typescript
import { cached, stored } from '@unchainedshop/cache';

const allProviders = cached('payment-providers', () => PaymentProviders.find().toArray());
await allProviders(); // loads and caches
await allProviders.invalidate(); // after a change

const memberships = stored<string[]>('assortment-product-ids');
await memberships.get(assortmentId, () => buildProductIds(assortmentId));
await memberships.set(assortmentId, productIds);
await memberships.delete(assortmentId);
```

`cached()`: concurrent calls share one load, resolved `null` is cached, rejections are not. `ttl` defaults to one minute in production and to no caching otherwise. With `cacheKey: (...args) => string` a cache keeps one entry per key and `invalidate(...args)` drops that entry. Every caller gets the cached value itself, so callers must not change it.

`stored()`: values are JSON and have no expiry; each instance keeps the ones it read for `ttl` and drops them as soon as any instance writes or deletes them. `get(id, build)` builds a missing value, stores it unless another write stored one meanwhile, and returns it; concurrent calls wait for the same build. `set(id, value)` returns whether the stored value changed. A failing adapter never fails the caller: reads build the value, and failed `set` and `delete` calls are logged as warnings.

| Export | Description |
|--------|-------------|
| `cached(name, fn, { ttl?, cacheKey? })` | Caches the results of `fn` in each instance |
| `stored(name, { ttl? })` | Keeps derived values in the cache adapter |
| `setCacheAdapter(adapter)` / `getCacheAdapter()` | The adapter, `createMemoryCache()` by default |
| `createRedisCache(options)` from `@unchainedshop/cache/redis` | Redis adapter |
| `CacheAdapter` | Interface for custom adapters: `publish(key)`, `subscribe({ drop, dropAll })`, `get(key)`, `set(key, json, { ifMissing })` returning whether the value changed, `delete(key)`, optional `shutdown` |

## What the engine caches

With `cached()`, in each instance: the payment, delivery and warehousing provider lists, the language, country and currency lists, the FIDO metadata of WebAuthn authenticators and the JWKS URL each OIDC issuer publishes in its discovery document. With `stored()`, in the adapter: the product ids of each filter and each assortment. Worker instances build the missing entries of both at startup, and every 10 minutes the `INVALIDATE_PRODUCT_ID_CACHES` worker rebuilds the filters when products or filters changed and the assortments when assortments, their links or their products changed.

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

Without a `client`, the adapter connects to `REDIS_URL` (with password, TLS and database, e.g. `rediss://user:password@redis:6380/2`), or else to `REDIS_HOST` (default `localhost`), `REDIS_PORT` (`6379`) and `REDIS_DB` (`0`). It needs Redis 6.2 or later, or Valkey.

| Option | Default | Description |
|--------|---------|-------------|
| `client` | from the variables above | A `@redis/client` client, sentinel or cluster, connected or not; invalidations arrive through `client.duplicate()` |
| `prefix` | `REDIS_PREFIX`, else `unchained:` | Prefix of the stored keys; invalidations go over the channel `<prefix><database>:invalidations`, with database 0 for Sentinel and Cluster clients |
| `timeout` | `250` | Milliseconds after which a command counts as failed |

`startPlatform` closes both connections on shutdown.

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

   `createCluster({ rootNodes })` works the same way, and `RedisEventEmitter({ client })` of `@unchainedshop/plugins/events/redis` takes the same clients.

2. **Give every environment (staging, a second shop) its own prefix, database or Redis.** Instances with the same prefix and database share their stored values and drop each other's cached ones.

3. **Size Redis for the stored product ids, without persistence.** Every value can be rebuilt from MongoDB, and a read that finds nothing rebuilds it before it answers, so Redis needs no `appendonly` or snapshots, and `maxmemory-policy allkeys-lru` may evict stored values.

Limits:

- An invalidation published while Redis is unreachable does not reach the other instances; they keep their value until it expires. A failed publish is logged as a warning.
- When the subscription of an instance connects again, the instance drops all its cached values, since it may have missed invalidations in between.
- While Redis is unreachable, filter and assortment reads that are not cached in the instance are built from MongoDB on every request.
- A change whose rebuild could not be stored, or raced with a change of the same assortment on another instance, reaches the store with the next run of the `INVALIDATE_PRODUCT_ID_CACHES` worker. Removed links and product assignments of assortments leave no trace for that worker and reach the store with the next change it detects.

## License

EUPL-1.2
