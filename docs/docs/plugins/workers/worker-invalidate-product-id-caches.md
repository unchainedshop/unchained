---
sidebar_position: 54
title: Invalidate Product ID Caches Worker
sidebar_label: Invalidate Product ID Caches
description: Rebuild the product ids of filters and assortments after changes
---

# Invalidate Product ID Caches Worker

Rebuilds the [product ids of all filters](../../platform-configuration/modules/filters.md#product-id-cache) when products or filters were created or changed since its last successful run, and the product ids of all assortments when assortments, their links or their product assignments were. One minute before the last run counts too, for clock skew between instances. Entries that stay the same publish no invalidation.

It repairs entries whose rebuild after a change could not be stored, for example while Redis was unreachable. Removed links and product assignments leave no timestamp, so they are only repaired with the next change the worker detects.

:::info Included in Base Preset
Registered automatically by `registerBasePlugins()` / `registerAllPlugins()`.
:::

## Registration

```typescript
import { pluginRegistry } from '@unchainedshop/core';
import { InvalidateProductIdCachesPlugin } from '@unchainedshop/plugins/worker/invalidate-product-id-caches';

pluginRegistry.register(InvalidateProductIdCachesPlugin);
```

## Auto-Scheduling

Runs every 10 minutes (cron `*/10 * * * *`, retries 0), configured on registration.

## Result

```json
{
  "rebuiltFilters": true,
  "rebuiltAssortments": false
}
```

## Adapter Details

| Property | Value |
|----------|-------|
| Key | `shop.unchained.worker-plugin.invalidate-product-id-caches` |
| Type | `INVALIDATE_PRODUCT_ID_CACHES` |
| Auto-Schedule | Every 10 minutes |
| Retries | 0 |
| Source | [worker/invalidate-product-id-caches](https://github.com/unchainedshop/unchained/tree/master/packages/plugins/src/worker/invalidate-product-id-caches) |

## Related

- [Search and Filtering](../../guides/search-and-filtering.md)
- [Worker System](../../extend/worker.md)
