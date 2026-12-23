---
sidebar_position: 19
title: Redis Events
sidebar_label: Redis Events
description: Distributed event system using Redis pub/sub
---

# Redis Events

Distributed event transport using Redis pub/sub, for deployments with multiple application instances. Payloads are JSON-serialized; connections are closed on platform shutdown via the adapter's `shutdown()` hook. While Redis is unreachable, the transport logs one warning and drops the events emitted in that time; its subscriptions resume when Redis is back.

Requires the `@redis/client` peer dependency, version 5 or later:

```bash
npm install @redis/client
```

## Registration

The Redis transport does not auto-register. Activate it with `setEmitAdapter()` before `startPlatform` (after `registerBasePlugins()`/`registerAllPlugins()`, which set the Node.js emitter):

```typescript
import { setEmitAdapter } from '@unchainedshop/events';
import { RedisEventEmitter } from '@unchainedshop/plugins/events/redis';

setEmitAdapter(RedisEventEmitter());
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `REDIS_URL` | - | Connection URL with password, TLS (`rediss://`) and database, e.g. `redis://user:password@redis:6379/2`; takes the place of the three variables below |
| `REDIS_HOST` | `localhost` | Redis server hostname |
| `REDIS_PORT` | `6379` | Redis server port |
| `REDIS_DB` | `0` | Redis database number |
| `REDIS_PREFIX` | `unchained:` | Prefix of the channels |

`RedisEventEmitter({ client, prefix })` takes a `@redis/client` client, sentinel or cluster, connected or not, and a prefix instead; it subscribes through `client.duplicate()`. Events go over the channels `<prefix><database>:<event>`, e.g. `unchained:0:ORDER_CHECKOUT`: pub/sub ignores the database number, so it is part of the channel name, and environments that share a Redis server stay apart by database or by prefix.

## Adapter Details

| Property | Value |
|----------|-------|
| Export | `RedisEventEmitter` |
| Source | [events/redis.ts](https://github.com/unchainedshop/unchained/blob/master/packages/plugins/src/events/redis.ts) |

For emitting and subscribing to events, see [Event System](../../extend/events.md).

## Related

- [Node.js Events](./events-node.md) - In-memory events
- [AWS EventBridge](./events-eventbridge.md) - Cloud-native events
