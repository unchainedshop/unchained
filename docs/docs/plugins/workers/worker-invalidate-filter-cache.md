---
sidebar_position: 54
title: Invalidate Filter Cache Worker
sidebar_label: Invalidate Filter Cache
description: Rebuild the product ids of all filters after product changes
---

# Invalidate Filter Cache Worker

Rebuilds the [product ids of all filters](../../platform-configuration/modules/filters.md#product-id-cache) when products were created or changed since its last successful run, with one minute of tolerance for clock skew between instances. A filter whose product ids stay the same is not written.

:::info Included in Base Preset
Registered automatically by `registerBasePlugins()` / `registerAllPlugins()`.
:::

## Registration

```typescript
import { pluginRegistry } from '@unchainedshop/core';
import { InvalidateFilterCachePlugin } from '@unchainedshop/plugins/worker/invalidate-filter-cache';

pluginRegistry.register(InvalidateFilterCachePlugin);
```

## Auto-Scheduling

Runs every 10 minutes (cron `*/10 * * * *`, retries 0), configured on registration.

## Result

```json
{
  "rebuilt": true
}
```

## Adapter Details

| Property | Value |
|----------|-------|
| Key | `shop.unchained.worker-plugin.invalidate-filter-cache` |
| Type | `INVALIDATE_FILTER_CACHE` |
| Auto-Schedule | Every 10 minutes |
| Retries | 0 |
| Source | [worker/invalidate-filter-cache](https://github.com/unchainedshop/unchained/tree/master/packages/plugins/src/worker/invalidate-filter-cache) |

## Related

- [Search and Filtering](../../guides/search-and-filtering.md)
- [Worker System](../../extend/worker.md)
