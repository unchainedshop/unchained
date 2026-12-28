# Migration Guide

**Important:** Always upgrade to the latest patch version of each major version before upgrading to the next major version.

---

## v4.9.x Security fixes (4.9.7)

### Work queue and event history: mail bodies and account tokens are obfuscated

- `defaultObfuscatedFields` adds `code`, `text` and `html`, so `Work.input`, the `WORK_*` events and the MCP work tools show `******` for the bodies of mails. A custom `blacklistedVariables` list replaces the defaults; spread them to get the new keys.
- The event history stores every payload with `defaultObfuscatedFields` obfuscated: the `token` of `USER_ACCOUNT_ACTION` and the `code` of order discounts are stored as `******`. Subscribers still get the plain payload. Code that read reset or verification tokens from the `events` collection, like end-to-end tests, reads them from the input of the `MESSAGE` work: `(await db.collection('work_queue').findOne({ type: 'MESSAGE', 'input.userId': userId, 'input.action': 'reset-password' })).input.token`.
- The Admin UI's *Retry Work* form refuses input that still contains `******`.

---

## v4.9.x Security fixes (4.9.5)

### `UNCHAINED_SECRET` for token access keys

`buildAccessKeyFromToken` throws without `UNCHAINED_SECRET`, so `Token.accessKey`, wallet downloads and requests with an `x-token-accesskey` header fail until it is set. Keys built before stay valid as long as the secret does not change.

### Actions for deleting users and reading roles and tokens

`removeUser` needs the `removeUser` action instead of `updateUser`, and `User.roles` and `User.tokens` need `viewUserRoles` and `viewUserTokens` instead of `viewUserPrivateInfos`. The built-in roles grant them like before; grant them to custom roles that should keep deleting users or reading roles and tokens.

### Payment context

- `checkoutCart(paymentContext: { paymentCredentials })` uses the order owner's stored credentials for that provider whose `token` matches. Checkout rejects malformed and unknown tokens. Omit the credential selection to use the preferred credential.
- Stripe ignores `amount`, `currency`, `customer`, the engine's `metadata` keys and the Connect fields `application_fee_amount`, `on_behalf_of`, `transfer_data` and `transfer_group` in the transaction context of `signPaymentProviderForCheckout` and `signPaymentProviderForCredentialRegistration`. Set settlement in a custom adapter if you need it.
- Checkout fails with `NoPaymentProviderError` or `NoDeliveryProviderError` when the selected provider is no longer among the supported providers of the cart.

### Private file uploads

Bulk imports and exports require a storage adapter that supports private uploads. The MinIO adapter rejects them before writing to the bucket. Storage deletion failures retain the file record for retry.

---

## v4.9.x Security fixes (4.9.2)

### PayPal: bind the PayPal order to the order payment

The PayPal plugin only accepts a PayPal order that carries the id of the order payment it pays. Set it when the storefront creates the PayPal order, for example with the PayPal JS SDK:

```js
createOrder: (data, actions) =>
  actions.order.create({
    purchase_units: [{ custom_id: cart.payment._id, amount: { currency_code: 'CHF', value: '100.00' } }],
  }),
```

Then pass the PayPal order id as before: `checkoutCart(paymentContext: { orderID })`. PayPal orders without the binding are refused. The order payment stores the PayPal order id as `transactionId`.

### Privileged users

A user whose roles grant the new `managePrivilegedUsers` action is privileged: by default every admin. Changing a privileged user (`setRoles`, `setUserTags`, `setUsername`, `setPassword`, `addEmail`, `removeEmail`, `updateUserProfile`, `removeUser`, `removeUserProductReviews`, `prepareUserAvatarUpload`, `impersonate`) and giving a user roles that make them privileged now require `managePrivilegedUsers` in addition to the action of the mutation. Nothing changes for admins. A custom role that was given `manageUsers` or `updateUser` (support staff, for example) can no longer change admins; grant it `managePrivilegedUsers` only if it should.

### Own passwords and user meta

- `setPassword` refuses the caller's own account. Change your own password with `changePassword` (needs the old password) or the password reset flow. Setting someone else's password is unchanged.
- Writing `meta` with `updateUserProfile` needs the new `updateUserMeta` action, which only admins have. To let customers edit their own meta, grant it in your roles, for example `role.allow(actions.updateUserMeta, (root, { userId } = {}, context) => !userId || userId === context.userId)` in a role added through `rolesOptions.additionalRoles`, or in your own logged-in role.

### Provider configuration

`PaymentProvider.configuration`, `DeliveryProvider.configuration` and `WarehousingProvider.configuration` need `managePaymentProviders`, `manageDeliveryProviders` and `manageWarehousingProviders`. Storefronts that read them as customers get `NoPermissionError`; read what you need from your own code instead.

### Work queue: sensitive fields are obfuscated by default

Without `options.worker.blacklistedVariables`, the keys of `defaultObfuscatedFields` (`@unchainedshop/utils`: `password`, `newPassword`, `oldPassword`, `authorization`, `secret`, `accessKey`, `accessToken`, `token`) are now obfuscated, case-insensitively and at any depth, in the `WORK_*` event payloads, in `Work.input`, `Work.result` and `Work.error` and in the MCP work tools. The stored work and the work adapters process keep the plain values.

- A custom list still replaces the defaults; spread them to add keys: `blacklistedVariables: [...defaultObfuscatedFields, 'apiKey']`. `[]` obfuscates nothing.
- A listed key that holds a plain object is filtered recursively instead of replaced.
- External workers and `WORK_*` subscribers that read a listed key now get `******`; read the work with `modules.worker.findWork({ workId })` instead.
- The Admin UI's *Retry Work* form starts from `Work.input` as GraphQL returns it, so it holds `******` for the listed keys. Replace them before you submit. The automatic retries of failed work are not affected.

### Work queue: work expires 30 days after it is scheduled

Work now stores `expires`, 30 days after `created` or `scheduled`, whichever is later, and a TTL index on `expires` deletes it. Migration `20261104120100` sets `expires` on the existing work and drops the old `created_-1` TTL index; it runs on the first start of an instance with the worker enabled. Code that inserts into `work_queue` directly must set `expires` (`computeWorkExpiry({ created, scheduled })` from `@unchainedshop/core-worker`). In a rolling deploy, an older instance that starts after the migration recreates `created_-1`; once every instance runs 4.9.2, run in `mongosh`:

```js
if (db.work_queue.getIndexes().some(({ name }) => name === 'created_-1')) db.work_queue.dropIndex('created_-1');
db.work_queue.updateMany({ expires: { $exists: false } }, [
  { $set: { expires: { $add: [{ $max: ['$created', '$scheduled'] }, 30 * 24 * 60 * 60 * 1000] } } },
]);
```

---

## v4.8 → v4.9

Node.js 24.22.1+ or 26.12.1+ is required.

### graphql-yoga 6

`@unchainedshop/api` requires `graphql-yoga` 6: `npm install graphql-yoga@^6`. Yoga options you pass to `startPlatform` change with it: `createGraphQLError` is gone (use `new GraphQLError`), envelop plugins come from `graphql-yoga` or `@envelop/core` 6, and if you set `logging` yourself, yoga's `Logger` throws on any `LOG_LEVEL` other than lowercase `trace`, `debug`, `info`, `warn` or `error` (Unchained's own logging is unaffected). GraphQL request bodies above 25 MB now get `413` unless you raise `maxRequestBodySize`.

### Stripe SDK v23 / API `2026-11-18.endive`

The Stripe plugin requires `stripe` 23 (`npm install stripe@^23.1`) and pins API version `2026-11-18.endive`, which rejects `payment_method_types`. Storefronts should send `allowed_payment_method_types` in the transaction context; the plugin still renames `payment_method_types` for them. Saved credentials now store and charge with `meta.allowed_payment_method_types`; credentials registered before the upgrade let Stripe derive the type from the saved payment method.

---

## v4.8.x Node 24, checkout locking, deprecated order mutations removed

- **Node 24.22.1 is the minimum.** The checkout lock uses `await using`, which Node 22 cannot parse.
- **Cart mutations take the checkout lock.** While a cart is being checked out they answer `OrderLockedError` (`extensions.code`), which is safe to retry.
- **The deprecated order mutations are removed.** `setOrderPaymentProvider` and `setOrderDeliveryProvider` become `updateCart`; `updateOrderDeliveryShipping`, `updateOrderDeliveryPickUp`, `updateOrderPaymentGeneric` and `updateOrderPaymentInvoice` become their `updateCart*` namesakes, which take the `orderId` instead of the delivery or payment id.
- **`ordersSettings.lockOrderDuringCheckout` is removed.** Delete it from your options; locking is unconditional.
- **Callers of `modules.orders.acquireLock`** must release every lock (the lease is renewed while held) and must not acquire `order:checkout:<orderId>` inside a cart mutation.

---

## v4.8.x Cross-site defaults tightened

The session cookie now defaults to `SameSite=Lax` (was `None`), the GraphQL endpoint no longer sends `Access-Control-Allow-Credentials` to a reflected origin, `/graphql` answers `415` for `application/x-www-form-urlencoded`, `multipart/form-data` and `text/plain`, and `/bulk-import` and `/temp-upload` answer `403` when a browser sends `Sec-Fetch-Site: cross-site`.

**Nothing to do** if your storefront talks to the engine with an `Authorization` header, or is served from the same origin as the engine, or you only use the Admin UI. Server-to-server clients send no fetch metadata and keep working.

**If a storefront on another origin authenticates with the session cookie**, it stopped working. Restore it explicitly, with an origin allow-list rather than the previous reflect-anything behaviour:

```bash
UNCHAINED_COOKIE_SAMESITE=none
```

```typescript
await startPlatform({
  cors: { origin: ['https://shop.example'], credentials: true },
});
```

Prefer moving that storefront to token authentication instead: a cookie sent cross-site with `Allow-Credentials` on a reflected origin means any website can act as your logged-in users.

---

## v4.8.x MCP: SDK v2, stateless `/mcp`

The MCP integration migrated from the monolithic MCP TypeScript SDK v1 to the split v2 SDK. The optional peer dependency was **renamed**: `@modelcontextprotocol/sdk` is no longer supported.

**If you have MCP enabled**, swap the peer (this shrinks the installed MCP footprint from ~94 transitive packages to 3):

```bash
npm uninstall @modelcontextprotocol/sdk
npm install @modelcontextprotocol/server
```

**If you have chat enabled**, the chat handlers no longer import any `@modelcontextprotocol/*` client package — the shop-configuration resources are read in-process. Chat deployments need `ai` and `@ai-sdk/mcp` (unchanged) **and** `@modelcontextprotocol/server`, because the chat tools are still derived through the engine's own `/mcp` endpoint. The engine still boots without any of these packages installed; `/mcp` then answers `503` and logs a warning naming the missing package instead of failing.

**Wire-behavior changes** (all spec-conformant; MCP Inspector, `@ai-sdk/mcp` and other current clients handle them transparently):

- `/mcp` is now **stateless**: every request is served by a fresh, per-request MCP server built from that request's authenticated context. No `Mcp-Session-Id` is issued or required, and the endpoint is safe behind load balancers and in multi-replica deployments.
- `/mcp` validates `Host` and browser `Origin` headers against the hostname in `ROOT_URL` (plus localhost aliases) before SDK dispatch. Set `ROOT_URL` to the public engine URL and configure reverse proxies to preserve the external `Host` header.
- `GET /mcp` (standalone SSE stream) and `DELETE /mcp` (session termination) now return `405`. The engine never used server-initiated notifications, so no capability is lost.
- Clients speaking the modern MCP protocol era (revision 2026-07-28, `server/discover`) are now supported in addition to the legacy `initialize` handshake era.
- Tool input schemas in `tools/list` now declare JSON Schema draft 2020-12 instead of draft-07; the schema content itself (properties, enums, descriptions, required fields) is unchanged.

Auth is unchanged: every request passes the same 401/403 admin wall as before (including the `WWW-Authenticate` / `.well-known/oauth-protected-resource` metadata used by OAuth setups).

The `zod` dependency range of `@unchainedshop/api` and `@unchainedshop/core` narrowed from `^3.25.76 || ^4` to `^4.2.0` (both packages only ever used the zod-4 API).

## v4.8.x DocumentDB Compatibility Mode Removed

`UNCHAINED_DOCUMENTDB_COMPAT_MODE` is no longer read. The helpers `isDocumentDBCompatModeEnabled` and `assertDocumentDBCompatMode` have been deleted from `@unchainedshop/mongodb`. Text indexes are now created unconditionally on every collection and `$text` queries run unconditionally. **If you still target AWS DocumentDB ≤4.0 or FerretDB 1.x, do not upgrade** — those runtimes do not support text indexes and startup will fail. Supported text-search targets now:

| Runtime | Text indexes | Since |
|---|---|---|
| MongoDB 4.4+ | ✅ | 2.6 |
| AWS DocumentDB 5.0+ | ✅ | Feb 2024 |
| AWS DocumentDB 8.0 | ✅ (Text Index V2) | 2026 |
| FerretDB 2.x | ✅ | 2.0 GA |
| AWS DocumentDB ≤4.0 | ❌ | not supported |
| FerretDB 1.x | ❌ | not supported |

Remove `UNCHAINED_DOCUMENTDB_COMPAT_MODE` from your deployment env. Any downstream code importing `isDocumentDBCompatModeEnabled` or `assertDocumentDBCompatMode` from `@unchainedshop/mongodb` must be deleted — there is no replacement.

## v4.8.x Index Refactor (Ops Migration)

This release refactors MongoDB indexes across every collection: compound indexes replace several singletons, new indexes cover previously unindexed hot paths, and a few unused indexes are removed. All *new* indexes are built automatically on boot via `buildDbIndexes`. However, **MongoDB does not drop removed indexes automatically** — they remain on existing production databases until explicitly dropped, consuming RAM and slowing writes.

Run the following `mongosh` script once per environment after deploying:

```js
// Old singletons now covered by compound indexes — safe to drop.
const toDrop = {
  orders:              ['deleted_1', 'userId_1', 'status_1'],
  order_positions:     ['productId_1_1'], // if exists under that exact name
  order_discounts:     ['trigger_1'],
  quotations:          ['userId_1', 'productId_1', 'status_1'],
  enrollments:         ['userId_1', 'productId_1', 'status_1'],
  products:            ['deleted_1', 'sequence_1', 'status_1'],
  product_texts:       ['locale_1'],
  product_variation_texts: ['locale_1'],
  product_media_texts: ['locale_1'],
  assortments:         ['deleted_1', 'isActive_1', 'isRoot_1', 'sequence_1'],
  assortment_texts:    ['locale_1'],
  assortment_media_texts: ['locale_1'],
  work_queue:          ['started_-1', 'scheduled_1', 'priority_-1', 'type_1'],
  payment_credentials: ['userId_1'],
  'payment-providers':      ['type_1', 'created_1', 'deleted_1'],
  'delivery-providers':     ['type_1', 'created_1', 'deleted_1'],
  'warehousing-providers':  ['type_1', 'created_1', 'deleted_1'],
  filter_productId_cache: ['filterId_1'],
};

for (const [coll, names] of Object.entries(toDrop)) {
  const existing = new Set(db.getCollection(coll).getIndexes().map(i => i.name));
  for (const name of names) {
    if (existing.has(name)) {
      print(`Dropping ${coll}.${name}`);
      db.getCollection(coll).dropIndex(name);
    }
  }
}
```

Run `db.<collection>.getIndexes()` to verify the actual index names in your deployment — MongoDB's auto-generated names follow the `field_direction` pattern (e.g. `userId_1`, `started_-1`), but partial indexes or custom names may differ. If a listed index doesn't exist, `dropIndex` will throw; the script above guards with a name-set check. Skipping this step is safe — the old indexes will simply continue to consume resources until you clean them up.

### Breaking: cryptopay plugin is now async

If you wire the cryptopay plugin directly, `configureCryptopayModule` is now `async`:

```diff
- const { cryptopay } = cryptopayPlugin.cryptopay.configure({ db });
+ const { cryptopay } = await cryptopayPlugin.cryptopay.configure({ db });
```

And `CryptopayTransactionsCollection(db)` is now `async` as well — it builds indexes on startup. Users loading the plugin via the standard `connectDefaultPluginsTo*` helpers don't need to change anything.

### Breaking: WebAuthn credential requests now carry `created`

New inserts into `accounts_webauthn_credentials_creation_requests` include a `created: Date` field used by a 15-minute TTL. Pre-existing records without this field will not auto-expire. Optionally clean them up once with:

```js
db.accounts_webauthn_credentials_creation_requests.deleteMany({ created: { $exists: false } });
```

### New environment variable

- `EVENTS_TTL_SECONDS` (default `172800` = 2 days): retention for the `events` collection. Previously hardcoded.

---

## v3 → v4

### Environment Variables

- **Breaking:** `UNCHAINED_TOKEN_SECRET` now requires a minimum of 32 characters. Update your secret if it was shorter in previous versions

### Peer Dependencies

When using the Express adapter (`@unchainedshop/api/express`), ensure you have the correct peer dependency versions:

```bash
npm install multer@">=2 <3" passport@">=0.7 <1" passport-strategy
```

For ticketing/crypto functionality:

```bash
npm install @scure/bip32@">=2" @scure/btc-signer@">=2"
```

### Custom Migrations

Migration IDs must now be between `19700000000000` and `99999999999999` (14 digits max). If you have existing migrations with 15-digit IDs (e.g., `202409302329000`), you'll need to update them.

**Recommended format:** `YYYYMMDDHHmmss` (e.g., `20240930232900`)

### MongoDB Driver Changes

The MongoDB driver now throws errors instead of returning error objects for certain operations:

```diff
// Collection.dropIndex() now throws when index doesn't exist
- const result = collection.dropIndex('my_index');
- if (result.errmsg) { /* handle error */ }
+ try {
+   await collection.dropIndex('my_index');
+ } catch (error) {
+   // Handle missing index error
+ }
```

**Note:** Ensure you `await` async operations to properly catch errors.

### Currency & Country Renames

```diff
- context.currencyContext / countryContext / localeContext
+ context.currencyCode / countryCode / locale

- Price.currency / Order.currency
+ Price.currencyCode / Order.currencyCode

- simulatedPrice(currency: ...) / catalogPrice(currency: ...)
+ simulatedPrice(currencyCode: ...) / catalogPrice(currencyCode: ...)
```

Update custom pricing plugins:
```diff
- ProductPricingSheet({ calculation, currency, quantity })
+ ProductPricingSheet({ calculation, currencyCode, quantity })
```

### Locale Context

When creating locale objects for API calls:
```diff
- locale: "de"
+ locale: new Intl.Locale("de")
```

### TokenSurrogate Property Rename

```diff
- token.chainTokenId
+ token.tokenSerialNumber
```

### ProductType Enum Naming Convention

All enum values now use SCREAMING_SNAKE_CASE:
```diff
- ProductType.TokenizedProduct
+ ProductType.TOKENIZED_PRODUCT

- type: "simple" / "configurable" / "bundle" / "plan"
+ type: "SIMPLE" / "CONFIGURABLE" / "BUNDLE" / "PLAN"
```

### Bulk Import

```diff
- import { BulkImportOperation } from '@unchainedshop/platform';
+ import { BulkImportOperation } from '@unchainedshop/core';
+ const handler: BulkImportOperation<unknown> = async (
```

### Login Function on Context

```typescript
// v4: login() is now available directly on context
export default async function loginResolver(_, args, context: Context) {
  const user = await context.modules.users.findUserByEmail(args.email);
  return context.login(user);
}
```

### User Creation

`modules.users.createUser` now accepts a plain password instead of a pre-hashed password:

```diff
- const hashedPassword = await modules.users.hashPassword(plainPassword);
- const user = await modules.users.createUser({ email, password: hashedPassword });
+ const user = await modules.users.createUser({ email, password: plainPassword });
```

### Mutations

Removed: `updateOrderPaymentCard`

Deprecated (use new cart mutations instead):
```diff
- setOrderDeliveryProvider / setOrderPaymentProvider
- updateOrderDeliveryShipping / updateOrderDeliveryPickUp
- updateOrderPaymentInvoice / updateOrderPaymentGeneric
+ updateCartDeliveryShipping / updateCartDeliveryPickUp
+ updateCartPaymentInvoice / updateCartPaymentGeneric
```

### Queries

```diff
- events(created: DateTime) / eventsCount(created: DateTime)
+ events(created: DateFilterInput) / eventsCount(created: DateFilterInput)

- deliveryInterfaces(type: DeliveryProviderType!)
+ deliveryInterfaces(type: DeliveryProviderType)  # type now optional
```

New filters: `Query.orders` accepts `paymentProviderIds`, `deliveryProviderIds`, `dateRange`; `Query.users` accepts `tags`

### Work Queue

```diff
- workQueueOptions: { retryInput: ... }
+ workQueueOptions: { transformRetry: ... }
```

### Plugins

- Twilio: `SMS` → `TWILIO`
- Payment plugins: `paymentProviderId` removed from adapter context
- MCP/AI packages now optional peer dependencies

### Plugin Middlewares

Plugin middlewares must now be wrapped in `initPluginMiddlewares`. When combining multiple plugin sets (e.g., base plugins with ticketing), wrap them together:

```diff
- connectBasePluginsToFastify(app);
- connectTicketingToFastify(app);
+ connect(fastify, platform, {
+   initPluginMiddlewares: (app) => {
+     connectBasePluginsToFastify(app);
+     connectTicketingToFastify(app);
+   }
+ });
```

See working example: [ticketing/boot.ts](https://github.com/unchainedshop/unchained/blob/e513c5835da37a01bbd576adcd205a643e841165/examples/ticketing/boot.ts)

### Admin UI

The Admin UI is now packaged and served automatically when installed. Simply install the package and enable it:

```bash
npm install @unchainedshop/admin-ui
```

```typescript
connect(fastify, platform, {
  adminUI: true,
  // ... other options
});
```

See working example: [kitchensink/src/boot.ts](https://github.com/unchainedshop/unchained/blob/e513c5835da37a01bbd576adcd205a643e841165/examples/kitchensink/src/boot.ts)

---

## v2 → v3

### Environment Variables

- Add `UNCHAINED_TOKEN_SECRET` (required)

### Dependencies

```bash
npm install @graphql-yoga/plugin-response-cache graphql-yoga cookie
npm uninstall @apollo/server-plugin-response-cache @apollo/server apollo-graphiql-playground
```

### Peer Dependencies

Some packages are now peer dependencies that must be installed manually:

```bash
# Required when using Express adapter (@unchainedshop/api/express)
npm install multer passport passport-strategy

# For ticketing/crypto functionality
npm install @scure/bip32 @scure/btc-signer
```

### Boot File Changes (Express)

```diff
- import { startPlatform, withAccessToken, connectPlatformToExpress4 } from '@unchainedshop/platform';
- import { defaultModules, connectDefaultPluginsToExpress4 } from '@unchainedshop/plugins';
+ import { startPlatform } from '@unchainedshop/platform';
+ import { connect } from '@unchainedshop/api/express';
+ import defaultModules from '@unchainedshop/plugins/presets/all.js';
+ import connectDefaultPluginsToExpress from '@unchainedshop/plugins/presets/all-express.js';

- const engine = await startPlatform({ ..., context: withAccessToken() });
- await engine.apolloGraphQLServer.start();
- connectPlatformToExpress4(app, engine, { corsOrigins: [] });
+ const engine = await startPlatform({ modules: defaultModules });
+ connect(app, engine, { initPluginMiddlewares: connectDefaultPluginsToExpress });
```

See working example: [kitchensink/src/boot.ts](https://github.com/unchainedshop/unchained/blob/e513c5835da37a01bbd576adcd205a643e841165/examples/kitchensink/src/boot.ts)

### Boot File Changes (Fastify)

```typescript
import Fastify from 'fastify';
import { startPlatform } from '@unchainedshop/platform';
import { connect } from '@unchainedshop/api/fastify';
import defaultModules from '@unchainedshop/plugins/presets/all.js';
import initPluginMiddlewares from '@unchainedshop/plugins/presets/all-fastify.js';

const fastify = Fastify();

const platform = await startPlatform({ modules: defaultModules });
connect(fastify, platform, { initPluginMiddlewares });
```

### Options Rename

```diff
- options: { accounts: { ... } }
+ options: { users: { ... } }

// Password validation example:
- startPlatform({ accounts: { password: { validateUsername: () => true } } });
+ startPlatform({ options: { users: { validateUsername: async () => true } } });
```

### Types Package Removed

The `@unchainedshop/types` package has been removed. Import types from their respective packages:

| Old Import | New Import |
|------------|------------|
| `@unchainedshop/types/api.js` → `Context` | `@unchainedshop/api` |
| `@unchainedshop/types/common.js` → `ModuleInput` | `@unchainedshop/mongodb` |
| `@unchainedshop/types/common.js` → `TimestampFields` | `@unchainedshop/mongodb` |
| `@unchainedshop/types/user.js` → `User` | `@unchainedshop/core-users` |
| `@unchainedshop/types/orders.js` → `Order`, `OrderPosition` | `@unchainedshop/core-orders` |
| `@unchainedshop/types/products.js` → `Product` | `@unchainedshop/core-products` |
| `@unchainedshop/types/files.js` → `File` | `@unchainedshop/core-files` |
| `@unchainedshop/types/worker.js` → `IWorkerAdapter` | `@unchainedshop/core` |
| `@unchainedshop/types/pricing.js` → pricing types | `@unchainedshop/core` |
| `@unchainedshop/types/filters.js` → `IFilterAdapter`, `FilterContext` | `@unchainedshop/core` |
| `@unchainedshop/types/warehousing.js` → `TokenSurrogate` | `@unchainedshop/core-warehousing` |
| `@unchainedshop/types/events.js` → `OrderStatus` | `@unchainedshop/core-orders` |

**Note:** The `Root` type is no longer exported. Use `unknown` instead in resolver signatures.

### Directors/Adapters Consolidation

All directors and adapters have been moved to `@unchainedshop/core`:

```diff
- import { WorkerDirector } from "@unchainedshop/core-worker";
- import { FilterDirector } from "@unchainedshop/core-filters";
- import { WarehousingDirector } from "@unchainedshop/core-warehousing";
+ import {
+   WorkerDirector,
+   FilterDirector,
+   WarehousingDirector,
+   WarehousingAdapter,
+   IWarehousingAdapter,
+   WarehousingContext,
+   IWorkerAdapter,
+   IFilterAdapter,
+   FilterContext,
+   TemplateResolver,
+   OrderPricingSheet,
+   OrderPricingRowCategory,
+   ProductPricingSheet,
+ } from "@unchainedshop/core";
```

### ACL and Roles Export Changes

```diff
- import { checkAction } from "@unchainedshop/api";
- import { actions } from "@unchainedshop/roles";
+ import { acl, roles } from "@unchainedshop/api";
// Usage: acl.checkAction(), roles.actions
```

### Context API Changes

The `req` object has been removed from context. Use the new `getHeader` method:

```diff
- export default async function myResolver(_, args, context: Context) {
-   const headerValue = context.req.headers["x-custom-header"];
- }
+ export default async function myResolver(_, args, context: Context) {
+   const headerValue = context.getHeader("x-custom-header");
+ }
```

### Accounts Module Merged into Users

```diff
- const user = await modules.accounts.findUserByEmail(email);
- const hash = hashPassword(password); // from @unchainedshop/api
+ const user = await modules.users.findUserByEmail(email);
+ const hash = await modules.users.hashPassword(password);
```

### File URL Method Change

```diff
- const url = modules.files.getUrl(file, params);
+ const url = file?.url && modules.files.normalizeUrl(file.url, params);
```

### Messaging Changes

`modules.messaging.renderToText` has been removed. Use a template library directly:

```diff
- const text = await modules.messaging.renderToText(template, data);
+ // Install mustache: npm install mustache @types/mustache
+ import Mustache from "mustache";
+ const text = Mustache.render(template, data);
```

### Pricing Sheet API Changes

```diff
- const pricing = modules.orders.pricingSheet(order);
- const positionPricing = modules.orders.positions.pricingSheet(orderPosition);
+ import { OrderPricingSheet, ProductPricingSheet } from "@unchainedshop/core";
+
+ const pricing = OrderPricingSheet({
+   calculation: order.calculation,
+   currencyCode: order.currencyCode,
+ });
+
+ const positionPricing = ProductPricingSheet({
+   calculation: orderPosition.calculation,
+   currencyCode: order.currencyCode,
+   quantity: orderPosition.quantity,
+ });
```

**Note:** `OrderPositionPricingSheet` has been renamed to `ProductPricingSheet`.

### Ticketing Package Changes

```diff
- import setupTicketing from "@unchainedshop/ticketing";
- setupTicketing(app, engine.unchainedAPI, { renderOrderPDF, createAppleWalletPass });
+ import setupTicketing, { TicketingAPI, ticketingModules } from "@unchainedshop/ticketing";
+ import connectTicketingToFastify from "@unchainedshop/ticketing/lib/fastify.js";
+ // or for Express:
+ // import connectTicketingToExpress from "@unchainedshop/ticketing/lib/express.js";
+ import ticketingServices from "@unchainedshop/ticketing/lib/services.js";
+
+ const platform = await startPlatform({
+   modules: { ...baseModules, ...ticketingModules },
+   services: { ...ticketingServices },
+ });
+
+ setupTicketing(platform.unchainedAPI as TicketingAPI, {
+   renderOrderPDF,
+   createAppleWalletPass,
+   createGoogleWalletPass,
+ });
+
+ // Connect in your middleware setup
+ connectTicketingToFastify(app);
```

See working example: [ticketing/boot.ts](https://github.com/unchainedshop/unchained/blob/e513c5835da37a01bbd576adcd205a643e841165/examples/ticketing/boot.ts)

### Authentication Mutations Removed

- `loginWithOAuth`, `linkOAuthAccount`, `unlinkOAuthAccount`
- `logoutAllSessions`
- `buildSecretTOTPAuthURL`, `enableTOTP`, `disableTOTP`
- `updateUserAvatar`, `addProductMedia`, `addAssortmentMedia` (use PUT upload)

### LoginMethodResponse Changed

```diff
- { id: String!, token: String!, tokenExpires, user }
+ { _id: String!, tokenExpires, user }  # Use cookies/access-keys for auth
```

### Password Parameters Renamed

```diff
- plainPassword / newPlainPassword / oldPlainPassword / totpCode
+ password / newPassword / oldPassword (totpCode removed)
```

### Create Mutations

```diff
- createProduct(product: { title: "...", type: "..." })
+ createProduct(product: { type: "..." }, texts: [{ locale: "en", title: "..." }])
```

Same pattern for: `createProductVariation`, `createProductVariationOption`, `createAssortment`, `createFilter`, `createFilterOption`

### Input Type Renames

- `UpdateProductTextInput` → `ProductTextInput`
- `UpdateAssortmentTextInput` → `AssortmentTextInput`
- `UpdateFilterTextInput` → `FilterTextInput`
- All `locale` fields: `String` → `Locale`

### Removed Fields

- `Price._id`, `Stock._id`, `Dispatch._id`, `PriceRange._id`
- `User.isTwoFactorEnabled`, `User.oAuthAccounts`
- `Shop.oAuthProviders`

### Module Functions → Services

```diff
- modules.orders.checkout(order)
+ services.orders.checkoutOrder(order)

- modules.orders.pricingSheet(order)
+ import { OrderPricingSheet } from '@unchainedshop/core';
+ OrderPricingSheet({ calculation: order.calculation, currencyCode: order.currencyCode })

- modules.accounts.findUserByEmail / setUsername / createUser
+ modules.users.findUserByEmail / setUsername / createUser

- modules.users.delete
+ services.users.deleteUser

- modules.filters.search.searchProducts
+ services.filters.searchProducts

- getOrderCart
+ services.orders.findOrInitCart
```

### Other Changes

- `addMultipleCartProducts` returns `Order!` instead of `[OrderItem]!`
- `removeUser(userId, removeUserReviews)` has new optional parameter
- Cart totals return `null` when cart is empty
- Custom login: use `context.login(user)` instead of `registerLoginHandlers`
- Account events: `USER_UPDATE_PASSWORD`, `USER_ACCOUNT_ACTION`

---

## Common Errors & Solutions

| Error | Solution |
|-------|----------|
| `Cannot find module '@unchainedshop/types/*'` | Types moved to respective packages (see table above) |
| `Property 'req' does not exist on type 'Context'` | Use `context.getHeader()` instead |
| `Module has no exported member 'checkAction'` | Use `acl.checkAction()` from namespace import |
| `Property 'accounts' does not exist` | Use `modules.users` instead |
| `Cannot find module '@unchainedshop/core-worker'` | Import directors from `@unchainedshop/core` |
| `Cannot find module 'multer'` or `'passport'` | Install peer dependencies: `npm install multer@">=2 <3" passport@">=0.7 <1"` |
| `Property 'pricingSheet' does not exist on modules.orders` | Import `OrderPricingSheet` from `@unchainedshop/core` |
| `hashPassword is not a function` | Use `modules.users.hashPassword()` |
| `Property 'currency' does not exist` (v4) | Renamed to `currencyCode` |
| `ProductType.TokenizedProduct is undefined` (v4) | Use `ProductType.TOKENIZED_PRODUCT` |
| `PASSWORD_INVALID` when using `createUser` (v4) | Pass plaintext password, not pre-hashed. The module hashes internally now |
| `UNCHAINED_TOKEN_SECRET` validation error (v4) | Secret must be at least 32 characters |
| Migration ID validation error (v4) | Use 14-digit IDs max (format: `YYYYMMDDHHmmss`) |
| `dropIndex` not catching errors | Use `await` and try/catch - MongoDB driver now throws instead of returning error objects |

---

## v1 → v2

### Node.js Requirements

WHATWG Fetch support required. Update Node to 18+ or enable Experimental Fetch support on Node.js 16+.

### Dependencies

```bash
npm install graphql@16
npm uninstall apollo-server-express body-parser graphql-scalars graphql-upload isomorphic-unfetch locale simpl-schema
```

### Boot File Changes

Remove custom login-with-single-sign-on and all code that involves loading standard plugins and/or gridfs/datatrans webhooks.

`startPlatform` no longer hooks into Express or starts the GraphQL server automatically. This change supports other backend frameworks and Lambda Mode.

```typescript
import { defaultModules, connectDefaultPluginsToExpress4 } from '@unchainedshop/plugins';
import { connect } from '@unchainedshop/api/express/index.js';

const engine = await startPlatform({ modules: defaultModules, /* ... */ });

await engine.apolloGraphQLServer.start();
connect(app, engine);
connectDefaultPluginsToExpress4(app, engine);
```

### Database Fields

The `userId` parameters used to set internal db fields (`updatedBy` / `createdBy`) have been removed from various functions. This will likely affect seed code. TypeScript will help identify affected locations.

### API Changes

Examine the API Breaking Changes in the Changelog for incompatibilities between 1.2 and 2.0.
