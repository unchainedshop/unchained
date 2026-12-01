---
sidebar_position: 8
title: Warehousing Module
sidebar_label: Warehousing
description: Inventory, stock management, and token handling
---

# Warehousing Module

The warehousing module manages inventory, stock levels, warehousing providers, and tokenized product handling.

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `reservationExpiresInMinutes` | `10` | How long a cart reserves tokenized products; checkout renews it |
| `paymentReservationExpiresInMinutes` | `30` | How long the reservation lasts once the payment is signed, e.g. for redirect payments |
| `getProtectedQuantity` | `() => 0` | `({ productId, orderId }) => number`: units withheld from that order, e.g. seats offered to a waitlist |
| `filterSupportedProviders` | all, oldest first | `({ providers, product, ... }, unchainedAPI) => providers`: the active providers that serve a product, for stock, dispatch and tokens |

Pass them as `options.warehousing` to `startPlatform`.

### Routing tokenized products

The first supported `VIRTUAL` provider of a tokenized product issues its tokens. A token stores that provider (`warehousingProviderId`) and keeps asking it for its metadata and whether it can be redeemed. With several virtual providers, route each product to one:

```typescript
await startPlatform({
  options: {
    warehousing: {
      filterSupportedProviders: async ({ providers, product }) => {
        const isPartnerEvent = (product as Product).tags?.includes('partner-x');
        return providers.filter(
          ({ type, adapterKey }) =>
            type !== 'VIRTUAL' || (adapterKey === 'shop.example.warehousing.partner-x') === isPartnerEvent,
        );
      },
    },
  },
});
```

### Protection and holds

That provider also decides how much of the product may be sold, through two delegates of its warehousing adapter. Products without a virtual provider use Unchained's defaults.

| Delegate | Unchained's default | Description |
|----------|---------------------|-------------|
| `protection.supply({ product, configuration, modules })` | `product.tokenization.supply` | Units the shop may sell in total, its own sold units included; `0` sold out, `-1` or `null` for no limit |
| `protection.protectedQuantity({ product, configuration, orderId, modules })` | `getProtectedQuantity` | Units withheld from that order |
| `holds({ modules })` | `modules.warehousing` | The [token reservations](#token-reservations) ledger |

Core services and ticketing reach them through `WarehousingDirector` (`reserveTokens`, `sellTokens`, `releaseTokenReservations`, …), never through the ledger directly.

An external system that sells its own stock is a supply snapshot: its adapter returns the last snapshot from `protection.supply` (`0` stops the sales) and refreshes it as often as it likes, e.g. in a worker scheduled with `WorkerDirector.configureAutoscheduling`. Unchained reserves and sells against that snapshot like against its own supply; what the external system guarantees between two snapshots is up to that system.

```typescript
registerVirtualWarehousing({
  adapterId: 'partner-x',
  tokenize: async (configuration, { orderPosition }) => sellAtPartnerX(configuration, orderPosition),
  supply: async ({ product }) => product.meta?.partnerXSupply ?? 0,
});
```

## Module API

Access via `modules.warehousing` in the Unchained API context.

### Provider Queries

| Method | Arguments | Description |
|--------|-----------|-------------|
| `findProvider` | `{ warehousingProviderId }` | Get a specific provider |
| `findProviders` | `query?, options?` | List warehousing providers |
| `allProviders` | — | All providers that aren't deleted, cached; for whole-list use, `findProvider` for single lookups |
| `count` | `query?` | Count providers |
| `providerExists` | `{ warehousingProviderId }` | Check if provider exists |

### Provider Mutations

| Method | Arguments | Description |
|--------|-----------|-------------|
| `create` | `doc` | Create a warehousing provider |
| `update` | `warehousingProviderId, doc` | Update provider |
| `delete` | `providerId` | Delete provider |

### Token Operations

For tokenized products (NFTs, digital assets):

| Method | Arguments | Description |
|--------|-----------|-------------|
| `findToken` | `{ tokenId }, options?` | Get a specific token |
| `findTokens` | `selector, options?` | List tokens |
| `tokensCount` | `selector?` | Count tokens |
| `findTokensForUser` | `{ userId } \| { walletAddresses }, options?` | Get user's tokens |
| `createTokens` | `tokens` | Batch create tokens, then emit `TOKEN_CREATED` for each |
| `updateTokenOwnership` | `{ tokenId, userId } \| { tokenId, walletAddress }` | Transfer token ownership |
| `invalidateToken` | `tokenId` | Revoke a token |
| `buildAccessKeyFromToken` | `token` | Generate an access key for a token |

### Token Reservations

Every `TOKENIZED_PRODUCT` with a `tokenization.supply` of 0 or more sells at most that many units; `-1` or no supply means no limit. Cart services reserve the units of an order when it adds them, checkout keeps them until the order is confirmed (sold) or rejected (released), and a cart that does not check out in time loses them. Each call is one atomic write on the product's `token_reservations` document, so no lock or transaction is involved. Supply changes go through `services.products.updateProduct`, which refuses a supply below the sold and reserved units (`ProductSupplyBelowReservedError`). When a worker instance starts, `services.warehousing.reconcileTokenReservations` settles the reservations a crash left behind: a cart gets an expiry again, a confirmed order sells, a rejected or deleted one releases. A migration counts the tokens sold before reservations existed. These functions are Unchained's default holds; core reaches them through `WarehousingDirector`, which adds the supply and the protected quantity of the product's owner.

| Method | Arguments | Description |
|--------|-----------|-------------|
| `reserveTokens` | `{ productId, orderId, quantity, supply, protectedQuantity?, expires? }` | Reserves `quantity` for the order if it fits the lower of `supply` and the stored supply minus `protectedQuantity`, keeps the reservation otherwise; returns how many it could hold (`null` without a supply). Without `expires` a reservation keeps its expiry, `null` never expires |
| `setTokenSupply` | `productId, supply` | Stores the supply unless the sold and reserved units exceed it; returns whether it did |
| `releaseTokenReservations` | `orderId, keep?` | Lowers the reservations of an order to the `keep` quantities per product, all of them without |
| `transferTokenReservations` | `fromOrderId, toOrderId` | Moves reservations to another cart, e.g. on login |
| `sellTokens` | `{ productId, orderId }` | Moves the reservation of the order into the sold units, once |
| `restockTokens` | `{ productId, quantity }` | Puts sold units back on sale, e.g. a cancelled ticket |
| `countReservedTokens` | `productId` | Sold and reserved units |
| `countAvailableTokens` | `{ productId, supply, protectedQuantity? }` | Units left, `null` without a supply |
| `findTokenReservations` | `{ orderId?, expires?: null }` | Reservations that have not expired, with their `productId` |
| `expireTokenReservations` | `orderId, { unchangedSince }` | Gives never-expiring reservations of the order an expiry again, if unchanged since then |

### Usage

```typescript
// Create a warehousing provider
await modules.warehousing.create({
  adapterKey: 'shop.unchained.warehousing.store',
  type: 'PHYSICAL',
  configuration: [],
});

// Find tokens for a user
const tokens = await modules.warehousing.findTokensForUser({
  userId: 'user-123',
});

// Transfer token ownership
await modules.warehousing.updateTokenOwnership({
  tokenId: 'token-id',
  userId: 'new-owner-id',
});
```

## Events

| Event | Payload | Description |
|-------|---------|-------------|
| `WAREHOUSING_PROVIDER_CREATE` | `{ warehousingProvider }` | Emitted when a warehousing provider is created |
| `WAREHOUSING_PROVIDER_UPDATE` | `{ warehousingProvider }` | Emitted when a warehousing provider is updated |
| `WAREHOUSING_PROVIDER_REMOVE` | `{ warehousingProvider }` | Emitted when a warehousing provider is removed |
| `TOKEN_CREATED` | `{ token }` | Emitted for each token once `createTokens` stored it |
| `TOKEN_OWNERSHIP_CHANGED` | `{ token }` | Emitted when a token is transferred to another user or wallet |
| `TOKEN_INVALIDATED` | `{ token }` | Emitted when a token is invalidated |

During checkout `TOKEN_CREATED` fires after `ORDER_CONFIRMED`, because the order is confirmed before its tokenized positions are tokenized; listen to `TOKEN_CREATED` when you need the tokens of an order.

```typescript
import { subscribe } from '@unchainedshop/events';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';

subscribe<{ token: TokenSurrogate }>('TOKEN_CREATED', async ({ payload: { token } }) => {
  // token.orderPositionId, token.productId, token.userId
});
```

## Related

- [Warehousing Plugins](../../plugins/warehousing/index.md) - Available warehousing adapters
- [ETH Minter](../../plugins/warehousing/warehousing-eth-minter.md) - NFT minting plugin
