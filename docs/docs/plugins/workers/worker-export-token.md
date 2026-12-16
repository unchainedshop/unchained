---
sidebar_position: 50
title: Export Token Worker
sidebar_label: Export Token
description: External worker for NFT/token minting and export processes
---

# Export Token Worker

An external worker placeholder for managing NFT/token minting and export processes.

:::info Included in Crypto Preset
Registered automatically by `registerCryptoPlugins()` / `registerAllPlugins()`.
:::

## Registration

```typescript
import { pluginRegistry } from '@unchainedshop/core';
import { ExportTokenPlugin } from '@unchainedshop/plugins/worker/export-token';

pluginRegistry.register(ExportTokenPlugin);
```

## Purpose

The Export Token Worker:

- Acts as a placeholder for external token minting systems
- Tracks the state of token export/minting processes

## How It Works

1. **Request the export**: `exportToken(tokenId, recipientWalletAddress)` adds `EXPORT_TOKEN` work with the token and the recipient
2. **Allocate the work**: the external system takes it with `allocateWork(types: [EXPORT_TOKEN])`
3. **External processing**: the minting/export happens outside Unchained
4. **Set the owner**: `updateTokenOwnership(tokenId, walletAddress)` moves the token to the wallet
5. **Finish the work**: `finishWork`; failed work is retried up to 5 times

`allocateWork`, `updateTokenOwnership` and `finishWork` need the `manageWorker` permission.

## Usage

### Allocate Export Work (from external system)

```graphql
mutation AllocateExportWork {
  allocateWork(types: [EXPORT_TOKEN], worker: "minter") {
    _id
    input
  }
}
```

The input holds the `token` and the `recipientWalletAddress`.

### Complete Export Work (from external system)

```graphql
mutation CompleteExport {
  updateTokenOwnership(tokenId: "token-id", walletAddress: "0xRecipientAddress...") {
    _id
    walletAddress
  }
  finishWork(
    workId: "work-id"
    success: true
    result: {
      transactionHash: "0x...",
      blockNumber: 12345
    }
  ) {
    _id
    status
  }
}
```

## Adapter Details

| Property | Value |
|----------|-------|
| Key | `shop.unchained.worker-plugin.export-token` |
| Type | `EXPORT_TOKEN` |
| External | `true` |
| Source | [worker/export-token](https://github.com/unchainedshop/unchained/tree/master/packages/plugins/src/worker/export-token) |

## Related

- [Token Ownership Workers](./worker-token-ownership.md)
- [ETH Minter Warehousing Plugin](../warehousing/warehousing-eth-minter.md)
- [External Worker](./worker-external.md)
- [Plugins Overview](./)
