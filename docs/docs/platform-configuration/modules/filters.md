---
sidebar_position: 5
title: Filters Module
sidebar_label: Filters
description: Product filtering and faceted search configuration
---

# Filters Module

The filters module manages product filtering and faceted search capabilities.

## Product ID Cache

The product ids of each filter, all of them and those of every option, are precomputed and kept by the [cache adapter](https://github.com/unchainedshop/unchained/blob/master/packages/cache/README.md): in memory, or in Redis when it is configured. A rebuild replaces the whole entry of a filter and is dropped if the filter's `updated` timestamp moved while it ran, so a rebuild overtaken by a newer change never overwrites its result. A search that finds no entry builds it, stores it unless a rebuild stored one meanwhile, and only then answers; concurrent searches wait for the same build. Every instance keeps the entries it read for one minute in production and drops them as soon as a rebuild on any instance replaces them. The [Invalidate Product ID Caches worker](../../plugins/workers/worker-invalidate-product-id-caches.md) rebuilds all filters every 10 minutes when products or filters changed.

The filters module has no configuration options.

## Events

| Event | Payload | Description |
|-------|---------|-------------|
| `FILTER_CREATE` | `{ filter }` | Emitted when a filter is created |
| `FILTER_UPDATE` | `{ filterId, options, updated }` | Emitted when a filter is updated |
| `FILTER_REMOVE` | `{ filterId }` | Emitted when a filter is removed |
| `FILTER_UPDATE_TEXT` | `{ filterId, filterOptionValue, text }` | Emitted when filter text is updated |

## More Information

For API usage and detailed documentation, see the [core-filters package on GitHub](https://github.com/unchainedshop/unchained/tree/master/packages/core-filters).
