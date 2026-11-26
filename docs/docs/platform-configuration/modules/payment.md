---
sidebar_position: 4
title: Payment Module
sidebar_label: Payment
description: Payment provider configuration and filtering
---

# Payment Module

The payment module manages payment provider selection and configuration.

## Configuration Options

```typescript
export type FilterProviders = (
  params: {
    providers: PaymentProvider[];
    order: Order;
  },
  unchainedAPI: UnchainedAPI,
) => Promise<PaymentProvider[]>;

export type DetermineDefaultProvider = (
  params: {
    providers: PaymentProvider[];
    order: Order;
    paymentCredentials?: PaymentCredentials[];
  },
  unchainedAPI: UnchainedAPI,
) => Promise<PaymentProvider | null>;

export interface PaymentSettingsOptions {
  filterSupportedProviders?: FilterProviders;
  determineDefaultProvider?: DetermineDefaultProvider;
}
```

### Custom Filtering

```typescript
await startPlatform({
  options: {
    payment: {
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

By default we return all providers based on the creation date and don't filter any. You can't return inactive payment providers in general.

### Default Provider Selection for New Orders

```typescript
await startPlatform({
  options: {
    payment: {
      determineDefaultProvider: async ({ order, providers }) => {
        return providers?.find(({ _id }) => _id === 'this-id-always-default') || null;
      },
    },
  },
});
```

By default the default provider is defined as first in list of providers matching credentials, if no credentials: first in list of providers (transformed by `filterSupportedProviders` first).

## Module API

Access via `modules.payment` in the Unchained API context: providers are under `modules.payment.paymentProviders`, stored credentials under `modules.payment.paymentCredentials`.

### Provider Queries

| Method | Arguments | Description |
|--------|-----------|-------------|
| `findProvider` | `{ paymentProviderId }, options?` | Get a specific provider |
| `findProviders` | `query?, options?` | List payment providers |
| `allProviders` | — | All providers that aren't deleted, cached; for whole-list use, `findProvider` for single lookups |
| `count` | `query?` | Count providers |
| `providerExists` | `{ paymentProviderId }` | Check if provider exists |

### Provider Mutations

| Method | Arguments | Description |
|--------|-----------|-------------|
| `create` | `doc` | Create a payment provider |
| `update` | `paymentProviderId, doc` | Update provider |
| `delete` | `paymentProviderId` | Delete provider |

### Payment Credentials

| Method | Arguments | Description |
|--------|-----------|-------------|
| `findPaymentCredential` | `{ paymentCredentialsId? \| userId?, paymentProviderId?, isPreferred?, token? }` | Get stored credentials |
| `findPaymentCredentials` | `query, options?` | List stored credentials |
| `count` | `query` | Count stored credentials |
| `credentialsExists` | `{ paymentCredentialsId }` | Check if credentials exist |
| `upsertCredentials` | `{ userId, paymentProviderId, _id?, token?, ...meta }` | Store or update credentials |
| `markPreferred` | `{ userId, paymentCredentialsId }` | Make credentials the user's preferred ones |
| `removeCredentials` | `paymentCredentialsId` | Remove credentials |
| `deleteUserPaymentCredentials` | `userId` | Remove all credentials of a user |

## Events

| Event | Payload | Description |
|-------|---------|-------------|
| `PAYMENT_PROVIDER_CREATE` | `{ paymentProvider }` | Emitted when a payment provider is created |
| `PAYMENT_PROVIDER_UPDATE` | `{ paymentProvider }` | Emitted when a payment provider is updated |
| `PAYMENT_PROVIDER_REMOVE` | `{ paymentProvider }` | Emitted when a payment provider is removed |

## More Information

For API usage and detailed documentation, see the [core-payment package on GitHub](https://github.com/unchainedshop/unchained/tree/master/packages/core-payment).
