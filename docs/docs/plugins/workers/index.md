---
sidebar_position: 7
title: Worker Plugins
sidebar_label: Workers
description: Background worker plugins for Unchained Engine
---

# Worker Plugins

Worker plugins handle background tasks like notifications, data processing, and scheduled jobs.

## Base Preset Workers

These workers are registered by `registerBasePlugins()` (from `@unchainedshop/plugins/presets/base`) and are strongly recommended for proper system operation:

| Adapter Key | Type | Description | When to Use |
|-------------|------|-------------|-------------|
| [`shop.unchained.worker-plugin.message`](./worker-message.md) | `MESSAGE` | Routes messages through templates to delivery workers | Always — central message routing for all notifications |
| [`shop.unchained.worker-plugin.email`](./worker-email.md) | `EMAIL` | Email notifications via Nodemailer | When sending transactional emails (order confirmations, etc.) |
| [`shop.unchained.worker-plugin.http-request`](./worker-http-request.md) | `HTTP_REQUEST` | Outbound HTTP webhooks | When integrating with external services via webhooks |
| [`shop.unchained.worker-plugin.bulk-import`](./worker-bulk-import.md) | `BULK_IMPORT` | Bulk data import from JSON streams | When importing products, prices, or media in bulk |
| [`shop.unchained.worker-plugin.bulk-export`](./worker-bulk-export.md) | `BULK_EXPORT` | Export shop entities as CSV files | When exporting catalog or user data |
| [`shop.unchained.worker-plugin.external`](./worker-external.md) | `EXTERNAL` | Placeholder for external workers | When delegating work to external systems (e.g. ERP) |
| [`shop.unchained.worker-plugin.heartbeat`](./worker-heartbeat.md) | `HEARTBEAT` | Test worker | When checking queue processing or simulating delays and failures |
| [`shop.unchained.worker-plugin.zombie-killer`](./worker-zombie-killer.md) | `ZOMBIE_KILLER` | Cleanup orphaned database records | Always — prevents stale data buildup |
| [`shop.unchained.worker-plugin.gc-guests`](./worker-gc-guests.md) | `GC_GUESTS` | Delete inactive guest accounts and their open carts | When expiring abandoned guest sessions |
| [`shop.unchained.worker-plugin.invalidate-carts`](./worker-invalidate-carts.md) | `INVALIDATE_CARTS` | Recalculate recently updated open carts | When refreshing cart pricing after tax or catalog changes |
| [`shop.unchained.worker-plugin.invalidate-product-id-caches`](./worker-invalidate-product-id-caches.md) | `INVALIDATE_PRODUCT_ID_CACHES` | Rebuild the product ids of filters and assortments after changes | Always — keeps product search current |
| [`shop.unchained.worker.error-notifications`](./worker-error-notifications.md) | `ERROR_NOTIFICATIONS` | Daily error reports | When you want daily summaries of worker failures |
| [`shop.unchained.worker-plugin.login-code`](./worker-login-code.md) | `LOGIN_CODE` | Mails login links with a one-time code | When the users module enables `loginCode` |

## SMS Workers

Registered by `registerAllPlugins()` (from `@unchainedshop/plugins/presets/all`):

| Adapter Key | Type | Description |
|-------------|------|-------------|
| [`shop.unchained.worker-plugin.twilio`](./twilio.md) | `TWILIO` | SMS via Twilio |
| [`shop.unchained.worker-plugin.bulkgate`](./worker-bulkgate.md) | `BULKGATE` | SMS via BulkGate |
| [`shop.unchained.worker-plugin.budgetsms`](./worker-budgetsms.md) | `BUDGETSMS` | SMS via BudgetSMS |

## Push Notifications

Registered by `registerAllPlugins()`:

| Adapter Key | Type | Description |
|-------------|------|-------------|
| [`shop.unchained.worker-plugin.push-notification`](./push-notification.md) | `PUSH` | W3C Web Push notifications |

## Currency Rate Workers

Registered by `registerCryptoPlugins()` (from `@unchainedshop/plugins/presets/crypto`) and `registerAllPlugins()`:

| Adapter Key | Type | Description |
|-------------|------|-------------|
| [`shop.unchained.worker.update-ecb-rates`](./worker-update-ecb-rates.md) | `UPDATE_ECB_RATES` | EUR exchange rates from ECB |
| [`shop.unchained.worker.update-coinbase-rates`](./worker-update-coinbase-rates.md) | `UPDATE_COINBASE_RATES` | Crypto/fiat rates from Coinbase |

## Enrollment Workers

Registered by `registerAllPlugins()`:

| Adapter Key | Type | Description |
|-------------|------|-------------|
| [`shop.unchained.worker-plugin.generate-enrollment-orders`](./worker-enrollment-order-generator.md) | `ENROLLMENT_ORDER_GENERATOR` | Generate orders from subscriptions |

## Token/NFT Workers

Registered by `registerCryptoPlugins()` (from `@unchainedshop/plugins/presets/crypto`) and `registerAllPlugins()`:

| Adapter Key | Type | Description |
|-------------|------|-------------|
| [`shop.unchained.worker-plugin.export-token`](./worker-export-token.md) | `EXPORT_TOKEN` | Token minting/export process |
| [`shop.unchained.worker-plugin.refresh-tokens`](./worker-token-ownership.md) | `REFRESH_TOKENS` | Refresh token ownership data |
| [`shop.unchained.worker-plugin.update-token-ownership`](./worker-token-ownership.md) | `UPDATE_TOKEN_OWNERSHIP` | External token ownership verification |

## Creating Custom Worker Plugins

See [Custom Worker Plugins](../../extend/worker.md) for creating your own worker adapters.
