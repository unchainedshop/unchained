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
| `reservationExpiresInMinutes` | `10` | How long a cart reserves tokenized products; signing the payment and checkout renew it |
| `getProtectedQuantity` | `() => 0` | `({ productId, orderId }) => number`: units withheld from that order, e.g. seats offered to a waitlist |

Pass them as `options.warehousing` to `startPlatform`.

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

Every `TOKENIZED_PRODUCT` with a `tokenization.supply` above 0 sells at most that many units; without one there is no limit. Cart services reserve the units of an order when it adds them, checkout keeps them until the order is confirmed (sold) or rejected (released), and a cart that does not check out in time loses them. Each call is one atomic write on the product's `token_reservations` document, so no lock or transaction is involved.

| Method | Arguments | Description |
|--------|-----------|-------------|
| `reserveTokens` | `{ productId, orderId, quantity, supply, renew?, expires? }` | Reserves `quantity` for the order if it fits, keeps the reservation otherwise; returns how many it could hold (`null` without a supply). `renew` starts a new expiry, `expires: null` never expires |
| `releaseTokenReservations` | `orderId, keep?` | Lowers the reservations of an order to the `keep` quantities per product, all of them without |
| `transferTokenReservations` | `fromOrderId, toOrderId` | Moves reservations to another cart, e.g. on login |
| `sellTokens` | `{ productId, orderId, quantity }` | Counts units as sold and drops the reservation of the order |
| `restockTokens` | `{ productId, quantity }` | Puts sold units back on sale, e.g. a cancelled ticket |
| `countReservedTokens` | `productId` | Sold and reserved units |
| `countAvailableTokens` | `{ productId, supply }` | Units left, `null` without a supply |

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
