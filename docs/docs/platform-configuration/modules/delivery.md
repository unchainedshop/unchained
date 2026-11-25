---
sidebar_position: 3
title: Delivery Module
sidebar_label: Delivery
description: Delivery provider configuration and filtering
---

# Delivery Module

The delivery module manages delivery provider selection and configuration.

## Configuration Options

```typescript
export type FilterProviders = (
  params: {
    providers: DeliveryProvider[];
    order: Order;
  },
  unchainedAPI: UnchainedAPI,
) => Promise<DeliveryProvider[]>;

export type DetermineDefaultProvider = (
  params: {
    providers: DeliveryProvider[];
    order: Order;
  },
  unchainedAPI: UnchainedAPI,
) => Promise<DeliveryProvider | null>;

export interface DeliverySettingsOptions {
  filterSupportedProviders?: FilterProviders;
  determineDefaultProvider?: DetermineDefaultProvider;
}
```

### Custom Filtering

```typescript
await startPlatform({
  options: {
    delivery: {
      filterSupportedProviders: async ({ order, providers }) => {
        return providers
          .toSorted((left, right) => {
            return new Date(left.created).getTime() - new Date(right.created).getTime();
          })
          .filter((provider) => {
            return process.env.NODE_ENV === 'production' ? provider._id !== 'free' : true;
          });
      },
    },
  },
});
```

By default we return all providers based on the creation date and don't filter any. You can't return inactive delivery providers in general.

### Default Provider Selection for New Orders

```typescript
await startPlatform({
  options: {
    delivery: {
      determineDefaultProvider: async ({ order, providers }) => {
        return providers?.find(({ _id }) => _id === 'this-id-always-default') || null;
      },
    },
  },
});
```

By default the default provider is defined as first in list of providers (transformed by `filterSupportedProviders` first).

## Module API

Access via `modules.delivery` in the Unchained API context.

### Provider Queries

| Method | Arguments | Description |
|--------|-----------|-------------|
| `findProvider` | `{ deliveryProviderId }, options?` | Get a specific provider |
| `findProviders` | `query?, options?` | List delivery providers |
| `allProviders` | — | All providers that aren't deleted, cached; for whole-list use, `findProvider` for single lookups |
| `count` | `query?` | Count providers |
| `providerExists` | `{ deliveryProviderId }` | Check if provider exists |

### Provider Mutations

| Method | Arguments | Description |
|--------|-----------|-------------|
| `create` | `doc` | Create a delivery provider |
| `update` | `deliveryProviderId, doc` | Update provider |
| `delete` | `deliveryProviderId` | Delete provider |

## Events

| Event | Payload | Description |
|-------|---------|-------------|
| `DELIVERY_PROVIDER_CREATE` | `{ deliveryProvider }` | Emitted when a delivery provider is created |
| `DELIVERY_PROVIDER_UPDATE` | `{ deliveryProvider }` | Emitted when a delivery provider is updated |
| `DELIVERY_PROVIDER_REMOVE` | `{ deliveryProvider }` | Emitted when a delivery provider is removed |

## More Information

For API usage and detailed documentation, see the [core-delivery package on GitHub](https://github.com/unchainedshop/unchained/tree/master/packages/core-delivery).
