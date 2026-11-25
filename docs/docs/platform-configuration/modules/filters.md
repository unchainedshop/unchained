---
sidebar_position: 5
title: Filters Module
sidebar_label: Filters
description: Product filtering and faceted search configuration
---

# Filters Module

The filters module manages product filtering and faceted search capabilities.

## Product ID Cache

The product ids of each filter, all of them and those of every option, are precomputed and kept by the [cache adapter](https://github.com/unchainedshop/unchained/blob/master/packages/cache/README.md): in memory, or in Redis when it is configured. A rebuild replaces the whole entry of a filter, and an older rebuild never overwrites a newer one; its generation is the filter's `updated` timestamp. A search that finds no entry builds it, stores it and only then answers, and concurrent searches wait for the same build. Every instance keeps the entries it read for `UNCHAINED_FILTER_CACHE_TTL_MS` (one minute by default) and drops them as soon as a rebuild on any instance replaces them.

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
