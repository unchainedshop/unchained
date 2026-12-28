# Unchained Engine v4.9

## Minor
- **Breaking: graphql-yoga 6** (`@unchainedshop/api`): the `graphql-yoga` peer is now `^6.0.1`, and the graphql-js engine swap is gone because yoga's own executor applies argument defaults again. See `MIGRATION.md`.
- **Breaking (Stripe plugin): `stripe` 23 and API version `2026-11-18.endive`** (`@unchainedshop/plugins`): intents use `allowed_payment_method_types`, and a `payment_method_types` transaction context is sent as `allowed_payment_method_types`, which the API version would otherwise reject. See `MIGRATION.md`.
- **Node.js 24.22.1+ or 26.12.1+ required** (`@unchainedshop/platform`): the engines range moves to the patched release of each supported line.
- All dependencies upgraded to the latest release of their current major.
- **web-push 4 is accepted** (`@unchainedshop/plugins`): the optional peer range now allows the ESM-only `web-push` 4.
- **Fastify apps start with `@fastify/session` 11.1.6** (`@unchainedshop/api`): the session store now implements the conditional `compareAndSet` write that 11.1.6 (GHSA-2hw7-jxfh-4rm3) requires of custom stores; before, the Fastify adapter failed at startup with "the store must implement compareAndSet".
- **Express temp uploads reject oversized multipart array indexes** (`@unchainedshop/api`): the upload parser limits `fieldArrayIndexLimit` to 100, and the `multer` peer requires 2.3 or later.

## Security
- **Breaking: PayPal orders are bound to the order payment they pay** (`@unchainedshop/plugins`): `charge()` accepted any completed PayPal order with the right amount and currency, so one PayPal payment could be replayed to pay any number of equal-priced orders. Storefronts now put the order payment id into `purchase_units[0].custom_id` when they create the PayPal order; other PayPal orders are refused before anything is captured. The SDK is loaded through its default export, so PayPal charges work again: `orders` was undefined in its ESM namespace and every charge failed. See `MIGRATION.md`. ([GHSA-pf69-hxqg-8q5j](https://github.com/unchainedshop/unchained/security/advisories/GHSA-pf69-hxqg-8q5j))
- **Only privileged users change privileged users** (`@unchainedshop/api`): a role with `manageUsers` could give itself or anybody the admin role or take it away, and a role that may update users could set an admin's password, change their e-mail or username, remove or impersonate them. Changing a user whose roles grant the new `managePrivilegedUsers` action (admin only by default), or giving a user such roles, now requires that action too. See `MIGRATION.md`. ([GHSA-pprf-rq6p-4h6h](https://github.com/unchainedshop/unchained/security/advisories/GHSA-pprf-rq6p-4h6h))
- **Breaking: `setPassword` refuses the caller's own account** (`@unchainedshop/api`): it sets a password without the old one, which a hijacked session could use to keep the account. Use `changePassword` or the password reset flow.
- **Breaking: writing `User.meta` needs the new `updateUserMeta` action** (`@unchainedshop/api`): customers could write their own `meta` through `updateUserProfile`, which the documented B2B pricing pattern trusts. Only the admin role has the action by default.
- **Breaking: `PaymentProvider.configuration`, `DeliveryProvider.configuration` and `WarehousingProvider.configuration` require the matching `manage*` action** (`@unchainedshop/api`): stored provider credentials were readable by anyone who could reach a provider through `Product.simulatedDispatches` or a cart's supported providers, which includes anonymous callers.
- **`confirmMediaUpload` only accepts the caller's own upload tickets** (`@unchainedshop/api`): it took a file id from the client with no ownership check, so any logged-in user could rewrite the type and size of any file record.
- **The MCP `order_management` TOP_CUSTOMERS action strips confidential service hashes** (`@unchainedshop/api`): it returned raw user documents including `services` — password hashes, plaintext reset tokens and the hashed access token — unlike every sibling normalizer.
- **A new password ends the sessions established with the old one** (`@unchainedshop/core-users`, `@unchainedshop/api`): `changePassword`, `resetPassword` and an admin's `setPassword` left existing sessions valid. The caller's own session is re-established, so changing your own password no longer signs you out.
- **The reset and verification token query resolvers no longer log the raw token** (`@unchainedshop/api`), and the express `/temp-upload` route authorizes before the multipart parser buffers the body, with multer size and part limits (`@unchainedshop/api`).
- **Sensitive work fields are obfuscated by default** (`@unchainedshop/utils`, `@unchainedshop/core-worker`): `buildObfuscatedFieldsFilter` never applied its default list and modified the work it masked. Without `blacklistedVariables`, `password`, `token`, `secret`, `authorization` and the other `defaultObfuscatedFields` are now obfuscated case-insensitively in `WORK_*` events, `Work.input`/`result`/`error` and the MCP work tools; the stored work and the work adapters process keep the plain values. See `MIGRATION.md`.
- **Password reset, enrollment and verification links stay out of the work queue and the event history** (`@unchainedshop/utils`, `@unchainedshop/core-events`): the mail bodies reached `Work.input`, the MCP work tools and the `WORK_*` events, and the `events` collection stored the plain token of every `USER_ACCOUNT_ACTION`, so a role with `viewEvents`, `viewWorkQueue`, `viewWork` or `manageWorker` could request a password reset for any user, admins included, and read the link. `code`, `text` and `html` join `defaultObfuscatedFields`, the event history stores payloads with `defaultObfuscatedFields` obfuscated, and the Admin UI's *Retry Work* form refuses input that still contains `******`. See `MIGRATION.md`.
- **Token access keys require `UNCHAINED_SECRET`** (`@unchainedshop/core-warehousing`, `@unchainedshop/api`): without it the key hashed only the token id and its owner, so anyone who knew both could forge an `x-token-accesskey`. See `MIGRATION.md`.
- **Checkout charges only stored payment credentials of the order owner** (`@unchainedshop/core`): a `paymentCredentials` object in the payment context now selects the owner's stored credentials with that token instead of reaching the adapter as sent.
- **Stripe intents keep the amount, currency, customer and metadata the engine sets** (`@unchainedshop/plugins`): the shopper's transaction context was applied last and could replace them or add Connect settlement fields; setup intents register only for the user who signed them. See `MIGRATION.md`.
- **Datatrans registers an alias only for the user who started the transaction and no longer logs the expected webhook signature** (`@unchainedshop/plugins`); in static-sign mode that was the sign key.
- **Payrexx and Saferpay webhooks only check out the payment they authorize** (`@unchainedshop/plugins`): a stale Payrexx payment checked out the cart's current pay-later payment, Saferpay signed without a secret when `SAFERPAY_PW` was unset, and a rejected Payrexx checkout cancelled the reservation of the gateway it was given.
- **Checkout rechecks that the selected delivery and payment providers are supported** (`@unchainedshop/core`): a provider kept from before the cart became ineligible could still be checked out when no provider was supported.
- **Removing an e-mail address revokes its verification and reset tokens, a WebAuthn challenge logs in once, and a new password also ends the sessions in which the user impersonates someone** (`@unchainedshop/core-users`).
- **`removeUser` checks the `removeUser` action, `User.roles` and `User.tokens` check `viewUserRoles` and `viewUserTokens`** (`@unchainedshop/api`) instead of `updateUser` and `viewUserPrivateInfos`. See `MIGRATION.md`.
- **`shopInfo.adminUiConfig.userTags` adds the stored user tags only for callers with `viewUsers`** (`@unchainedshop/api`).
- **Bulk import payloads are private files** (`@unchainedshop/api`): their GridFS URLs derive from the upload time and served the payload without a signature.
- **A CSV export whose download URL fails removes its file, and cells that start like a formula get a leading `'`** (`@unchainedshop/core`): MinIO stored private exports in the public bucket before it refused the URL.
- **MCP tools log the action instead of the parameters** (`@unchainedshop/api`), which included passwords and provider configuration; order and user lookups omit provider configuration and credential tokens, and `ADD_MEDIA` refuses failed downloads.
- **Wallet pass handlers no longer log the access key** (`@unchainedshop/ticketing`), and ERC metadata no longer signs private product media (`@unchainedshop/plugins`).
- **Admin UI: order items render the product title as text, Matomo no longer receives `token` query parameters, and `/external` frames only configured extension links.**
- The example apps no longer create and log an admin access token when `NODE_ENV` is `production`.

## Patch
- **Work expires 30 days after it is scheduled** (`@unchainedshop/core-worker`): the work queue deleted work 30 days after `created`, so work scheduled further ahead was deleted before it ran. Migration `20261104120100` adds `expires` to existing work. See `MIGRATION.md`.
- **Confirming and rejecting an order run once** (`@unchainedshop/core`): `confirmOrder` and `rejectOrder` read the order again under their lock, so concurrent calls no longer send the delivery and mint the tokens twice, or reject an order that was just confirmed (#817).
- **A guest login keeps the account's bookmarks** (`@unchainedshop/core`): with `mergeUserCartsOnLogin: false`, logging in from a guest session without bookmarks deleted all bookmarks of the account (#816).
- MCP `WORKER_PROCESS_NEXT` returns the work it processed instead of answering before it finished (`@unchainedshop/api`).
- **MinIO removes the uploaded object when `MINIO_UPLOAD_PREFIX` is set** (`@unchainedshop/plugins`).
- **The ETH minter counts the tokens of its contract** (`@unchainedshop/plugins`): it filtered by the contract standard, so ERC721 serials restarted with every order and stock never decreased. The Fastify ERC metadata route matches the requested serial again.
- **Audit log hashes cover nested fields and a failed write no longer blocks the following ones** (`@unchainedshop/events`); `verify()` still accepts entries hashed before.

# Unchained Engine v4.8

## Minor
- **Breaking (MCP deployments): MCP migrated to the MCP TypeScript SDK v2 — the optional peer dependency is renamed from `@modelcontextprotocol/sdk` to `@modelcontextprotocol/server`, shrinking the installed MCP footprint from 94 packages to 3** (`@unchainedshop/api`). The `/mcp` endpoint is now **stateless**: every request is served by a fresh per-request MCP server built from that request's authenticated context, so no `Mcp-Session-Id` is issued or required, `GET`/`DELETE /mcp` return `405`, the abandoned-session memory growth of the old in-process session map is gone, and the endpoint works multi-replica. Cross-user session reuse is now impossible by construction (there are no sessions), while the per-request 401/403 admin wall — including the `WWW-Authenticate`/`.well-known/oauth-protected-resource` metadata — is unchanged. Clients speaking the modern MCP protocol era (2026-07-28, `server/discover`) are now supported alongside the legacy `initialize` era; tool schemas in `tools/list` are otherwise content-identical but declare JSON Schema draft 2020-12 instead of draft-07. Chat no longer needs any `@modelcontextprotocol/*` client package: the shop-configuration resources are read in-process (admin-gated), and tools continue to flow through `@ai-sdk/mcp`, which is protocol-native (chat deployments still install `@modelcontextprotocol/server`, since the tools are served by the engine's own `/mcp` endpoint). If the new peer is missing, the engine boots with a warning and `/mcp` answers `503` instead of crashing. The express chat handler was also fixed (it passed an MCP-SDK transport into `createMCPClient`, which throws since `@ai-sdk/mcp` v2 — fastify had been fixed earlier) and aligned with fastify (`stepCountIs(500)`, no hardcoded `temperature`, MCP client closed on all paths). The `/mcp` endpoint is now covered by an integration test suite (raw JSON-RPC + `@ai-sdk/mcp` interop); `zod` ranges in `@unchainedshop/api` and `@unchainedshop/core` narrowed to `^4.2.0`. See `MIGRATION.md`.
- **External dependency reduction: the four library replacements remove 9 installed external packages, including sub-dependencies, from a complete production engine install.** `p-memoize` + `expiry-map` (declared by 6 packages; also orphaning `type-fest`, `mimic-function`, `map-age-cleaner`, `p-defer`) are replaced by `memoizeWithTTL`, newly exported from `@unchainedshop/utils` — same semantics: concurrent callers share the in-flight promise regardless of TTL, the TTL counts from settlement, resolved `null` is cached, rejections are never cached; `@kontsedal/locco` is replaced by a MongoDB-backed order lock in `@unchainedshop/core-orders` using the same `locco-locks` collection (no migration), same contention semantics (unique key index, upsert-when-expired, retries for up to 2 s) — but fail-closed: if the unique index cannot be ensured the module refuses to start instead of handing out locks that do not exclude (previously an index failure was only logged), and a lock timeout now throws an `Error` with `cause: 'LOCKED'` instead of locco's `RetryError`; `safe-stable-stringify` is replaced by `safeStringify`, newly exported from `@unchainedshop/logger` — circular references serialize as `"[Circular]"`, shared (non-circular) references serialize normally, BigInt (primitive or boxed) becomes a string; JSON log keys now appear in insertion order instead of sorted, which leaves `@unchainedshop/logger` with zero runtime dependencies; `hashids` is replaced by `crypto.randomInt` over the same unambiguous alphabet — order/quotation/enrollment numbers keep their look but are now always 6 characters (hashids occasionally produced 7); existing persisted numbers are unaffected.
- **Ticketing: `@parse/node-apn` is now an optional peer dependency.** PDF-only ticketing setups no longer install its 21-package subtree; Apple Wallet pass-update pushes throw a descriptive error if the package is missing, and a package that is installed but fails to load logs the real load error. Together with the replacements above, a clean install of all framework packages using `npm --omit=dev --omit=optional` falls from 93 to 63 external installed package nodes: 30 fewer (−32.3%), covering 28 distinct package names.
- **Dependency metadata cleanup across all packages.** Every package now declares exactly what it imports instead of relying on npm workspace hoisting: 13 core-\* modules declare `@unchainedshop/mongodb`, `@unchainedshop/core` declares `zod`, api declares `graphql` and `mongodb` as peers plus all 17 core-\* packages it imports, plugins declares `braintree` and `@noble/curves`/`@noble/hashes` as optional peers; 11 declared-but-never-imported dependencies were removed. Apps that accidentally imported an undeclared transitive may need to declare it themselves now.
- `Quotation.price: Price` is now exposed in GraphQL (`@unchainedshop/api`) — buyers can read the proposed unit price (minor units of the quotation's currency) before accepting, instead of having to add the quotation to the cart to learn the price. Proposal `meta` and `context` (the seller's `quotationContext`, potentially containing internal pricing rationale) deliberately stay off the public type. How a proposed price affects cart calculation remains project-specific (`transformItemConfiguration` + a project pricing adapter).
- `makeQuotationProposal`'s `quotationContext` is now persisted to `quotation.context` before processing (`@unchainedshop/core`) — giving `modules.quotations.updateContext` its intended caller and letting adapters derive proposals from persisted state in `quote()`. The manual quotation adapter (`shop.unchained.quotations.manual`) reads `quotation.context.price` (proposed unit price, minor units) and `quotation.context.expires` accordingly: `makeQuotationProposal(quotationId, { price: 1584 })` persists a priced proposal.
- **Breaking: DocumentDB compatibility mode removed.** `UNCHAINED_DOCUMENTDB_COMPAT_MODE` is no longer read and the `isDocumentDBCompatModeEnabled` / `assertDocumentDBCompatMode` exports have been deleted from `@unchainedshop/mongodb`. Text indexes and `$text` queries now run unconditionally. Supported text-search targets: MongoDB 4.4+, AWS DocumentDB 5.0+ (text search added Feb 2024), AWS DocumentDB 8.0, FerretDB 2.x. **Do not upgrade on AWS DocumentDB ≤4.0 or FerretDB 1.x** — startup will fail.
- **MongoDB index refactor across the whole codebase.** Compound indexes now cover the common filter+sort shapes on `orders`, `order_positions`, `order_payments`, `order_deliveries`, `order_discounts`, `quotations`, `enrollments`, `products`, `product_texts`, `product_variation_texts`, `product_media_texts`, `assortments`, `assortment_texts`, `assortment_media_texts`, `users`, `token_surrogates`, `payment_credentials`, `work_queue`, and the payment/delivery/warehousing provider collections. Missing single-field indexes were added on `order_payments.paymentProviderId`, `order_deliveries.deliveryProviderId`, `enrollments.periods.orderId`, `users.services.web3.verified`, `users.tags`, `users.lastLogin.timestamp`, `token_surrogates.walletAddress`, `currencies.contractAddress`, `media_objects.path`, and the entire `cryptopay_transactions` collection (previously unindexed). Redundant singletons covered by new compounds were dropped, and the unused `order_discounts.trigger` index was removed. See `MIGRATION.md` for the ops-side cleanup needed on existing production databases.
- **Breaking (cryptopay plugin):** `CryptopayTransactionsCollection` and `configureCryptopayModule` are now async — the cryptopay plugin now builds indexes on startup. Callers wiring the plugin directly must `await cryptopay.configure({ db })`.
- New `EVENTS_TTL_SECONDS` environment variable to configure the retention of the `events` collection (previously hardcoded to 2 days).
- New TTL (15 min) on `accounts_webauthn_credentials_creation_requests` — ephemeral challenge records no longer accumulate. Insertions now set a `created: Date` field; existing pre-upgrade records remain until the next manual cleanup.
- Ticketing package no longer registers its own `{meta.cancelled}` index on `token_surrogates` — the index is now owned by `@unchainedshop/core-warehousing` (as part of a composite with `productId`).
- **Breaking:** `modules.warehousing.buildAccessKeyForToken(tokenId)` renamed to `modules.warehousing.buildAccessKeyFromToken(token)`. The function now takes the full `TokenSurrogate` object and returns `Promise<string>` (no longer nullable). This removes an N+1 lookup pattern in token GraphQL resolvers.
- **Breaking (Payrexx plugin):** environment variables `DATATRANS_SUCCESS_PATH`, `DATATRANS_ERROR_PATH`, `DATATRANS_CANCEL_PATH` renamed to `PAYREXX_SUCCESS_PATH`, `PAYREXX_ERROR_PATH`, `PAYREXX_CANCEL_PATH`.
- **Breaking (Stripe plugin):** Stripe API pinned to `2026-03-25.dahlia`; peer dependency widened to `stripe >= 19 < 22`. Upgrade `stripe` to v21 if you depend on this plugin.
- **Breaking (api context):** the internal `_inLoginMethodResponse` marker on `user` is now the exported symbol `IN_LOGIN_RESPONSE` from `@unchainedshop/api`. Custom express/fastify middlewares that read this flag must import the symbol.
- **Breaking (Fastify adapter):** session registration now uses `rolling: false` and `saveUninitialized: false`, and login/logout flows explicitly call `await req.session.save()`. Custom Fastify session integrations may need the same treatment.
- **Breaking (Roles):** `Mutation.setRoles` now throws when an unknown role name is supplied (previously accepted silently).
- New `Query.registeredEventTypes: [String!]!` for introspecting events registered via `@unchainedshop/events`.
- New DataLoader `tokenExportStatusLoader` exposed on the GraphQL context; token type resolvers use it to batch status lookups.
- `services.warehousing.isTokenInvalidateable({ token, product? })` now accepts an optional `product` to skip the redundant lookup in hot paths.
- `Mutation.changePassword` is now allowed for any logged-in user with the correct current password (was previously admin-only).
- Schedule parser rewritten to a field-advancing algorithm — same `schedule.parse.cron(...)` / `schedule.parse.text(...)` API, dramatically faster for daily and hourly cadences.
- ESLint upgraded to v10 across the workspace; Stripe SDK updated alongside.
- Permission resolution refactored for performance (Map-based lookup, early exit).
- Cart recalculation no longer blocks boot. The startup provider-invalidation sweep, which recalculated every recently-touched cart inline and could spike MongoDB on a cold connection pool after a restart, is replaced by an `INVALIDATE_CARTS` worker (`@unchainedshop/plugins`) that recalculates carts sequentially through the work queue. It is autoscheduled monthly (1st at 00:00 local server time — so the year-boundary run lands at local midnight on Jan 1, when new-year tax rates take effect; keep the server's `TZ` set to the relevant jurisdiction), and `setupWorkqueue` enqueues an immediate, non-blocking, no-retry work item on boot in the cases that previously recalculated inline (gated by `invalidateProviders` / `UNCHAINED_DISABLE_PROVIDER_INVALIDATION` as before).
- New `GC_GUESTS` worker (`@unchainedshop/plugins`) garbage-collects dormant guest users and their carts. A guest is considered stale once **both** `created` and `lastLogin.timestamp` are older than `guestUserMaxAgeInDays` (env `UNCHAINED_GUEST_USER_EXPIRY_DAYS`, default 30); collected guests are removed via `deleteUserService`, which cascade-deletes their open carts. Autoscheduled daily at 02:30. Staleness is decided **solely on the user document** — neither the user's `updated` field nor cart `updated` grants a reprieve, because both are bumped by background/system writes (billing, contact, address normalisation, and the `INVALIDATE_CARTS` recalculation sweep) that do not represent the guest actually being present and would otherwise keep dead guests alive indefinitely. **Caveat:** `lastLogin.timestamp` is the only "presence" signal, and it is bumped only on (re-)login and by the `heartbeat` mutation. Clients that do **not** call `heartbeat` leave it frozen at account creation, so a long-lived guest session with an open cart will be considered stale (and collected together with its cart) once `created` ages past the cutoff. Call `heartbeat` periodically from active sessions if you want them to survive GC.

## Security
- **Breaking: the session cookie now defaults to `SameSite=Lax` instead of `None`, and the GraphQL endpoint no longer answers cross-origin requests with `Access-Control-Allow-Credentials`** (`@unchainedshop/api`): the previous defaults let any website read and mutate the API as the logged-in user. Set `UNCHAINED_COOKIE_SAMESITE=none` and pass your own `cors` option to `startPlatform` to restore the old behaviour for a storefront on another origin. See `MIGRATION.md`. ([GHSA-774c-x9hf-j87f](https://github.com/unchainedshop/unchained/security/advisories/GHSA-774c-x9hf-j87f))
- **Breaking: `/graphql` rejects `application/x-www-form-urlencoded`, `multipart/form-data` and `text/plain` with 415, and `/bulk-import` and `/temp-upload` reject browser requests carrying `Sec-Fetch-Site: cross-site` with 403** (`@unchainedshop/api`): these are the request shapes a cross-site HTML form can send without a preflight. Server-to-server clients send no fetch metadata and are unaffected. ([GHSA-774c-x9hf-j87f](https://github.com/unchainedshop/unchained/security/advisories/GHSA-774c-x9hf-j87f))
- **The Payrexx webhook verifies which order payment it may act on** (`@unchainedshop/plugins`): it checked out whatever `transaction.referenceId` named, so an unauthenticated POST could confirm an arbitrary order — including one whose payment provider is not Payrexx and whose adapter allows pay-later — and a non-string `referenceId` reached the id filter as a MongoDB operator. ([GHSA-2qrc-w7mc-j6cr](https://github.com/unchainedshop/unchained/security/advisories/GHSA-2qrc-w7mc-j6cr))
- **The Apple IAP webhook fails closed without a shared secret** (`@unchainedshop/plugins`): with `APPLE_IAP_SHARED_SECRET` unset, `password !== APPLE_IAP_SHARED_SECRET` compared `undefined` with `undefined` and let anonymous callers reach order checkout and enrollment termination. The secret is now required and compared in constant time. ([GHSA-g889-345v-v6j5](https://github.com/unchainedshop/unchained/security/advisories/GHSA-g889-345v-v6j5))
- **Signed GridFS upload URLs expire and cannot be replayed** (`@unchainedshop/plugins`): the PUT branch never compared the signed expiry against the clock, and its "already linked" guard tested `expires === null` while `linkFile` unsets the field, so a used upload URL stayed a permanent write capability on that file. ([GHSA-4m6j-2f8h-6p9c](https://github.com/unchainedshop/unchained/security/advisories/GHSA-4m6j-2f8h-6p9c))
- **Uploaded files are no longer served inline on the engine origin** (`@unchainedshop/plugins`): downloads echoed the uploader's `Content-Type` with no disposition, so an HTML or SVG upload executed as script next to the GraphQL endpoint and the session cookie. Responses now carry `nosniff` and a sandbox CSP, and only known-safe image, audio and video types are served inline. ([GHSA-4m6j-2f8h-6p9c](https://github.com/unchainedshop/unchained/security/advisories/GHSA-4m6j-2f8h-6p9c))
- **Token ownership requires a subject** (`@unchainedshop/api`): exporting a token to a wallet removes its `userId`, so `token.userId === userId` compared `undefined` with `undefined` and granted anonymous callers `viewToken` and `updateToken` on every exported token — reading it and its `accessKey`, and invalidating it. ([GHSA-5rrj-3q6r-796m](https://github.com/unchainedshop/unchained/security/advisories/GHSA-5rrj-3q6r-796m))
- **`verifyEmail` no longer hands a foreign session to the token owner** (`@unchainedshop/api`): it migrated the caller's cart and bookmarks into the account the token belongs to and logged that browser in as the token owner, so luring a signed-in customer onto a verification link moved their cart, billing address and contact to the attacker. Guest sessions keep being migrated. ([GHSA-6cfp-2g2j-6jv3](https://github.com/unchainedshop/unchained/security/advisories/GHSA-6cfp-2g2j-6jv3))
- **Checkout takes its lock before reading the order** (`@unchainedshop/core`): concurrent `checkoutCart` calls for one cart all passed the status check before any held the lock and then each processed the same order from a stale snapshot, so one charge produced several enrollments and several tokens sharing one serial number. ([GHSA-c7j6-77hq-jg8r](https://github.com/unchainedshop/unchained/security/advisories/GHSA-c7j6-77hq-jg8r))
- **Cart mutations and checkout now exclude each other** (`@unchainedshop/api`, `@unchainedshop/core`, `@unchainedshop/core-orders`): cart mutations and the login cart merge now take the checkout lock and answer `OrderLockedError` while it is held, so a position added during the payment call is no longer confirmed on an order whose charged total predates it. ([GHSA-c7j6-77hq-jg8r](https://github.com/unchainedshop/unchained/security/advisories/GHSA-c7j6-77hq-jg8r))
- **Breaking: the deprecated `setOrderPaymentProvider`, `setOrderDeliveryProvider`, `updateOrderDeliveryShipping`, `updateOrderDeliveryPickUp`, `updateOrderPaymentGeneric` and `updateOrderPaymentInvoice` mutations are removed** (`@unchainedshop/api`): they were an unlocked route into a cart being charged; use `updateCart`, `updateCartDelivery*` and `updateCartPayment*`.
- **The login cart merge awaits its own writes** (`@unchainedshop/core`): merged positions could land in the target cart after its recalculation had already run.
- **Payment adapters only accept a payment that belongs to the order** (`@unchainedshop/plugins`): Cryptopay settled a fiat order for an underpaid or unpriced crypto transfer, Datatrans and Saferpay accepted a transaction issued for another order payment (Datatrans transactions must now carry the `refno` from `signPaymentProviderForCheckout`), and Apple IAP trusted receipt info sent with the checkout. ([GHSA-6rxv-f6h5-vhp7](https://github.com/unchainedshop/unchained/security/advisories/GHSA-6rxv-f6h5-vhp7))
- **The Fastify adapter rotates the session id on login and logout** (`@unchainedshop/api`): it assigned the user to whichever session the request already carried, so a session planted before the login kept working afterwards. Express rotated already, through passport. ([GHSA-gqwv-8jc2-f4pc](https://github.com/unchainedshop/unchained/security/advisories/GHSA-gqwv-8jc2-f4pc))
- **`signPaymentProviderForCheckout` requires the `updateOrderPayment` action** (`@unchainedshop/api`, 4.8.16): it signed any order payment id it was given, so a logged-in user could open a payment session on another user's order ([GHSA-qrw7-mrg7-4pr8](https://github.com/unchainedshop/unchained/security/advisories/GHSA-qrw7-mrg7-4pr8)).

## Patch
- **Breaking: Node 24.22.1 is the minimum supported runtime** — the checkout lock uses `await using`, which Node 22 cannot parse.
- **Breaking: `ordersSettings.lockOrderDuringCheckout` is removed** (`@unchainedshop/core-orders`) — nothing read it and checkout locking is unconditional.
- `updateCart` rejects an empty-string `orderId`, `paymentProviderId` or `deliveryProviderId` with `InvalidIdError` (`@unchainedshop/api`).
- `OrderItemNotFoundError` and `OrderDiscountNotFoundError` carry `itemId` / `discountId` in `extensions` (`@unchainedshop/api`).
- **Order locks are renewed while held** (`@unchainedshop/core-orders`): callers of `modules.orders.acquireLock` must release every lock, and code running inside a cart mutation must not acquire `order:checkout:<orderId>`.
- **nodemailer 10 is accepted** (`@unchainedshop/plugins`): the optional peer range now allows `nodemailer` 10, so projects can install 10.0.9 or later, which fixes the addressparser advisories still open in 9.x (CVE-2026-90776, GHSA-v53p-9fqp-m79j, GHSA-g57g-f23g-4646).
- **Audit users always name someone** (`@unchainedshop/events`): OCSF users without a login are `anonymous` (type Unknown) for requests and the engine (type System) otherwise, instead of an empty object, which OCSF rejects.
- **Validation errors are reported once** (`@unchainedshop/api`): the graphql-js engine swap also handed graphql's validation rules to `useEngine`, which appends them to the rules yoga already registers, so every operation was validated twice and every validation error came back twice.
- **Product variations keep their order** (`@unchainedshop/core-products`, `@unchainedshop/core`): variations had no order field, the bulk importer upserted them in parallel and `findProductVariations` did not sort, so `ConfigurableProduct.variations` returned the axes in whatever order the concurrent inserts landed, and a re-import in a new order changed nothing. Variations now carry a `sortKey`: the bulk importer upserts them one after another and sets it from their position in the payload (a reorder in a later import is applied), `modules.products.variations.create` appends after the product's last variation when no `sortKey` is given (like product media), and `findProductVariations` sorts by it. The `product_variations` index on `productId` becomes `{ productId, sortKey }`. Existing variations without `sortKey` sort first, in their previous order, until the next import.
- **`SimpleProduct.simulatedDispatches` and `simulatedStocks` return every provider pair once and honour `deliveryProviderType`** (`@unchainedshop/core`, `@unchainedshop/api`): the services appended the accumulated result to itself for every delivery provider, so n delivery providers produced 2ⁿ−1 rows, and the resolvers never passed `deliveryProviderType` on. The result now has one row per delivery and warehousing provider pair, restricted to the requested delivery provider type: `SHIPPING` by default, as the schema declares, or every type with an explicit `deliveryProviderType: null`. Clients that relied on the default also returning pickup providers need to pass `PICKUP` or `null`. `TokenizedProduct.simulatedStocks`, which has no type argument, keeps covering every delivery provider.
- **Order mails show the shipping address as delivery address** (`@unchainedshop/platform`): the default order confirmation, order rejection and delivery forwarding templates read the delivery address from `context.deliveryAddress`, a key nothing writes (`updateCartDeliveryShipping` stores `context.address`), so they always printed the billing address. That includes the `DELIVERY` mail with which `shop.unchained.delivery.send-message` forwards shipping orders to the fulfilment address. `getOrderSummaryData` now reads `context.address` and keeps `context.deliveryAddress` as a fallback.
- **A provider whose plugin is not registered no longer breaks every cart** (`@unchainedshop/core`): the supported-provider lookups asked the delivery, payment and warehousing directors about every provider, and they throw when no adapter is registered for a provider's `adapterKey`. A single stale provider (plugin removed or renamed, or provider created before its plugin was deployed) made `createCart`, `addCartProduct` and every other cart recalculation fail with `Unexpected error.`, and broke `Order.supportedDeliveryProviders` and `Order.supportedPaymentProviders`. Such providers now count as inactive and are logged with a warning; operations that address that one provider still fail with the adapter error.
- **Subscriptions no longer multiply with every generated order** (`@unchainedshop/core-orders`): `modules.orders.create` dropped `originEnrollmentId`, so the orders that the `ENROLLMENT_ORDER_GENERATOR` worker places for an enrollment lost the link to it, and checking them out created a further enrollment for the plan product. Every billing period doubled the customer's active enrollments and with them the generated orders. Generated orders now keep `originEnrollmentId`. Enrollments created by this bug are not removed automatically: their `orderIdForFirstPeriod` is an order that is also listed in the `periods` of another enrollment.
- **Filtered product searches keep their order again** (`@unchainedshop/core`): once the searched products outnumbered the products of a selected filter option, `productFacetedSearch` returned them in the filter's order. Text search combined with a filter (e.g. a brand) lost its relevance order, assortment listings lost their `sortKey` order, and several values of one filter came back grouped by value. Regression since v3.0, where the native `Set.prototype.intersection` (which iterates the smaller set) replaced an order-preserving helper.
- User role changes and deletion now prevent removing the sole active administrator. GraphQL reports a typed `LastAdminError`, and Admin UI explains that another active user must be promoted before the sole administrator can be removed or demoted.
- **Checkout crash for carts containing quotation items fixed** (`@unchainedshop/core-quotations`): `isProposalValid` called `isExpired` without options, which unconditionally destructured `{ referenceDate }` — every `checkoutCart` with a quotation-based position threw `TypeError` instead of completing (or instead of the intended "Quotation expired" error). `isExpired`'s options are now optional; checkout of an actually expired quotation now surfaces `detailCode: QuotationInvalidError` ("Quotation expired or fulfilled…", typo fixed) inside `OrderCheckoutError`. Regression-covered by a new quotation→cart→checkout integration test.
- Logged-in users can now view their own quotations (`@unchainedshop/api`): `Query.quotation` was admin-only because the `loggedIn` role never granted `viewQuotation` — owners could create quotations (and answer them) but not read them back. Now owner-checked via the existing `isOwnedQuotation` predicate.
- `QUOTATION_REMOVE` event is now emitted when requested quotations are deleted during user removal (was registered but never fired).
- MCP `quotation_management` tool description no longer advertises the unimplemented `REQUEST` action.
- **Consistent named errors across all core services** (`@unchainedshop/core`): every service-level `throw` now carries an error `name` (surfaced as `extensions.detailCode` by API wrappers like `OrderCheckoutError`) instead of a bare `Error` — new names: `ContactMissingError`, `BillingAddressMissingError`, `NoDeliveryProviderError`, `NoPaymentProviderError`, `QuotationInvalidError`, `ProductNotFoundError`, `InvalidQuantityError`, `ProductWrongStatusError`, `OrderNotFoundError`, `PaymentProviderNotFoundError`, `DeliveryProviderNotFoundError`, `SignedURLPreparationError`, `FileNotFoundError` (existing `NoItemsError` unchanged). Messages are unchanged, so message-matching clients keep working.
- `processQuotationService` now threads the quotation document like `processOrderService` threads orders: re-fetches happen only after an adapter hook actually ran, cutting redundant round-trips per lifecycle transition. `modules.quotations.updateProposal`/`updateContext` now return the post-update document (previously the pre-update one).
- Datatrans v2 merchant split rounding fixed (sum now exactly matches order total).
- PayPal Checkout error wrapping now preserves the original `cause`.
- Cryptopay webhook secret check uses timing-safe comparison.
- Apple Wallet (`apple-handler-express`) switched from `res.writeHead` to `res.status` / `res.setHeader` for Express 5 compatibility.
- Apple Wallet PKPass update fix.
- Fastify Apple Wallet wildcard route corrected (`*` → `/*`).
- New Fastify route for the PDF print handler.
- Bulk importer error messages now include Zod validation issue summaries.
- Bulk import: sequence is now correctly required.
- Worker module log output redacts work payload (logs structured fields only).
- Explicit Fastify session `save()` after login/impersonation.
- `initDb` in `@unchainedshop/mongodb` now ensures the connection lifecycle.
- Linting cleanup of `packages/platform/bin/unchained.js`.

# Unchained Engine v4.7

## Minor
- **Server-side bulk export system.** A new `BULK_EXPORT` worker (`@unchainedshop/plugins`) moves product, assortment and filter exports off the client and onto the server, generating CSV files through a configurable exporter factory. Exports can opt individual data in or out, are grouped by type, expose a recent-exports view with a count in the admin-ui side navigation, and produce download links that expire after one hour. Meta export/import is supported for products, filters and assortments.
- **User data export.** A default user-export handler exports a user's orders, quotations, reviews and enrollments; the admin-ui gains a user-export flow with configurable fields.
- **Batch user lookup.** `@unchainedshop/core-users` can now find users in batches by usernames and by emails, backing DataLoader-style resolution instead of per-user queries.

## Patch
- Bulk import now batches its payload to avoid large-payload errors, with adjusted product/assortment/filter import normalizers.
- Fixed Stripe attempting to initialize without a configured `apiToken`.
- Fixed a product-export schema issue and a price-export typo.
- Fixed the bulk-export return value; exported files download automatically on export success.
- Fixed an orders performance regression (v4.6.2).

# Unchained Engine v4.6

## Minor
- Added OCSF-compliant audit trail system in `@unchainedshop/events` for security monitoring and compliance (SOC 2, GDPR, HIPAA). Enable with `UNCHAINED_AUDIT_ENABLED=true`.
- Added new demo data CLI tool (`tools/demo-data-cli`) for seeding development environments with realistic e-commerce data.
- Typo fix: `FULLFILLED` → `FULFILLED` in `OrderStatus` and `QuotationStatus` enums. Update any code referencing these status values.
- Typo fix: `services.quotations.fullfillQuotation` → `services.quotations.fulfillQuotation`. Update any code calling this service.
- Removed `Mutation.setBaseAssortment` and `Assortment.isBase` field. Base assortment concept has been removed from the API.
- Removed `findOrderPaymentByContextData` from payment module in favor of more specific `findOrderPaymentByTransactionId`.
- Added timing-safe string comparison utility in `@unchainedshop/utils` for secure token validation.

## Patch
- Fix `initDb` in `@unchainedshop/mongodb` incorrectly removing database on exit (now only in test mode).
- Fix WebAuthn not using `generateDbObjectId` for credential creation requests.
- Improved security documentation with SECURITY.md and deployment security guide.
- Various test infrastructure improvements and package description updates.

# Unchained Engine v4.5

## Minor

- `setAccessToken` utility function removed from `@unchainedshop/platform`. Use `modules.users.setAccessToken(username, plainSecret)` from `@unchainedshop/core-users` directly instead. The new method handles SHA-256 hashing internally.
- Removed `@breejs/later` dependency. The schedule parsing is now handled by a native implementation in `@unchainedshop/core`. If you were using `later.parse.cron()` or `later.parse.text()` directly, import `schedule` from `@unchainedshop/core` instead.
- MongoDB peer dependency now requires version 7.x. Update `mongodb` to `>= 7 < 8`, `mongodb-memory-server` to `>= 11 < 12`, and `@mongodb-js/zstd` to `>= 7 < 8`.
- WebAuthn implementation migrated from optional peer dependency `fido2-lib` to `@passwordless-id/webauthn` built-in. Custom WebAuthn integrations should be reviewed and tested.
- Provider module query APIs changed: `findProviders()` and `count()` in delivery, payment, and warehousing modules now accept structured query objects (`DeliveryProviderQuery`, `PaymentProviderQuery`, `WarehousingProviderQuery`) instead of raw MongoDB filters.
- Multiple functions moved from GraphQL resolvers to core services layer. New services available: `services.files.createFileDownloadURL()`, `services.orders.resolveOrderItemDispatches()`, `services.orders.removeCartDiscount()`, `services.products.findProductSiblings()`, `services.products.simulateConfigurablePriceRange()`, `services.warehousing.resolveTokenStatus()`, `services.warehousing.isTokenInvalidateable()`, `services.filters.removeFilter()`, `services.delivery.simulateDeliveryPricing()`, `services.payment.simulatePaymentPricing()`.


# Unchained Engine v4.4

## Minor
- Small breaking change for `Mutation.createProduct` and BulkImport Product payloads: type is now an enum of uppercase types. This is needed so users understand how to pass the types. Admin UI changes needed.
- Improve performance of facet filtering by 2x
- Upgrade to Zod 4
- Improve Admin UI for ticketing and add a new "Messages" tab to the Work Queue so it's easier to track messaging based work items
- Support for MongoDB Node.js driver 7.0
- Inline connect-mongo including copyright due to untrusted downstream dependencies
- Add more loaders to improve product variation fetching
- Adds Node.js 25 support

## Patch
- Fix Admin UI Date Formats to use browser default
- Fix GridFS plugin crashing when an already existing asset _id is used to write files. Now removes the existing binary first.
- Fix types for updateTexts in core modules assortments, products and filters
- Fix Keycloak MCP auth in oidc example
- Fix v4 regression to re-introduce user scoped filter plugins
- Fix v4 regression not returning impersonator during impersonation in Query.impersonator
- Improve rounding behavior in orders
- Improve Readme's

# Unchained Engine v4.3

## Minor
- Delivery Providers now expose the pick-up locations too #656
- Permissions have been updated with a new enrollUser permission
- Admin UI: Now shows menu items and actions dynamically according to permissions of a user
- Admin UI: Improved retry option
- Node.js 25 by default in Dockerfiles

## Patch
- Fix OrderStatisticsRecord (add missing field count)
- Improved performance of cold boots and price fields
- Fixed issue with bulk importing media and files not beeing found after
- Fixed postfinance checkout to round correctly

# Unchained Engine v4.2

## Minor
- Removed obsolete PickMUp delivery provider because it's not compatible anymore with the API of Migros
- Stores Plugin now allows to set the stores without JSON.stringifying the value
- Added various factory methods to simplify plugin development
- Added two new actions viewWorkQueue and viewWork do better control custom ACL cases
- Started to harmonize actions with admin ui permission checker
- Improved DX in examples by handing over the default case of start platform + chat + plugin middlewares for frontify and express
- Added new static landing page when Admin UI package is not installed (used in minimal)
- Various improvements for the Admin UI

## Patch
- Fix tokensCount crashing
- Fix a case where delivery/payment/warehousing providers returned as empty array when using explicit null in queries
- Fix a problem where adding a product to the cart twice led to two order positions when it should just increase the quantity
- Fixed AI image generator to use mime/lite (already used in the project) instead of the "file-type" dependency
- Filter caches are invalidated on startup without blocking server boot
- Nodemailer is now optional, only needed when interception is turned off and MAIL_URL is set.
- Improved findSiblings performance
- Improved searchProducts in assortments performance by using the assortment loader


# Unchained Engine v4.1

## Minor
- Add warehousing provider loader and slightly improve performance when warehousing is involved (for ex. delivery estimations on many products)

## Patch
- Fix a case where the expiry of the enrollment was calculated wrongly
- Fix catalog price calculation bug with leveled prices #670
- Fix unchained supporting ai@5.0.80+ (breaking change with experimental feature)

# Unchained Engine v4.0 ("Tell")

This release brings you FerretDB and cloud-hosted MongoDB support (AWS / Azure) via the DocumentDB SDK. You can now run Unchained against a PostgreSQL database: https://ferretdb.com. Be warned, the performance penalty is quite significant currently. Additionally, you can't use `queryString` arguments in queries like `searchProducts` or `countries` at this time.

We also added experimental MCP support 🤖, so any AI app can now read and manage data in Unchained. We've also added an AI chat feature to the Admin UI.
Known limitations:
- Only users with admin role can access the MCP server.
- If you want to use the MCP server in clients like Claude Code, Visual Studio, etc., you need to either set an Access Token or enable OAuth 2.1. Check out our OIDC example to see how this can be achieved.
- We will bring more tools to the table with upcoming minor releases, currently only basic product management is enabled

Then, we started to make it easier for you to hide products and assortments from search by exposing functional factory methods for creating the appropriate filter plugins:

```ts
import { registerProductDiscoverabilityFilter } from '@unchainedshop/core';
registerProductDiscoverabilityFilter({ hiddenTagValue: 'hidden' });
```

The current admin-ui Copilot feature only supports local development only but if you want to configure it to work with any OpenAI compatible SDK, you can do so by importing connectChat from admin-ui, suitable for your environment (express/fastify)

```
import { expressRouter, connectChat } from '@unchainedshop/api/lib/express/index.js';

connectChat(expressApp, {
      model: provider.model('...'),
      imageGenerationTool { model: openai.image('...') },
      ...
    });
```
You can also extend this by adding additional custom tools 


```
connectChat(expressApp, {
      ...
      tools: { ..additionalTools }
    });
```

**Attention: If you upgrade to this version from <3, first upgrade to the latest v3 to not miss any migrations.**

## Major
- Bulk Import now validates data against Zod schemas, returning early with an error when the structure is invalid. This allows developer to see errors while streaming, resolving certain import errors later on in the work queue due to wrong data formats.
- Bulk Import: `BulkImportOperation` type moved from `@unchainedshop/platform` to `@unchainedshop/core` and now requires a generic type parameter.
- Added `Mutation.updateCartPaymentInvoice`, `Mutation.updateCartPaymentGeneric`, `Mutation.updateCartDeliveryPickUp`, `Mutation.updateCartDeliveryShipping`. Those mutations do not only change the provider's configuration but also set the provider as current provider on the cart/orderId provided. As this new flow is superior to the old one involving calling multiple mutations and holding a deliveryId/paymentId in memory for clients, we deprecated the following mutations: `Mutation.updateOrderDeliveryShipping`, `Mutation.updateOrderDeliveryPickUp`, `Mutation.updateOrderPaymentInvoice`, `Mutation.updateOrderPaymentGeneric`, `Mutation.setOrderPaymentProvider`, `Mutation.setOrderDeliveryProvider`
- Removed `CARD` type for payments. We never used it and it doesn't make sense to provide card data in plaintext. Removing `Mutation.updateOrderPaymentCard`.
- Boolean filter types do not support an undefined or null state of values and whenever the key is set in a filter query and it's of type SWITCH (for ex. `[{ key: "meta.feeds.googleAds" }]` it will only show products that have a value of true. You can still do a "NOT" filtering by explicitly providing a value of false or 0: `[{ key: "meta.feeds.googleAds", value: "false" }]`
- `Query.eventsCount` and `Query.events` now accept a DateFilterInput (start/end range) for the created date.
- The Locale Context has been refactored and all API's that had the old chaotic naming: What was once countryContext, currencyContext or localeContext is now countryCode, currencyCode, locale throughout the system. This affects GraphQL API parameters (e.g., `currency` → `currencyCode` in simulatedPrice, catalogPrice, etc.), the `Price` type (`Price.currency` → `Price.currencyCode`), pricing sheet interfaces, and plugin contexts. Please check MIGRATION.md for the full list of affected fields.
- Platform: Use `transformRetry` instead of `retryInput` to adjust re-scheduling behavior in startPlatform `workQueueOptions`.
- Platform: New `workQueueOptions` parameter `enabledQueueManagers` can be adjusted to customize the work queue managing plugins (#634).
- Twilio SMS worker plugin renamed from `SMS` to `TWILIO`.
- Payment plugins: `paymentProviderId` removed from adapter context. Access it through the provider object instead.

## Minor
- Add Node.js v24 support
- Bundle Products now support pricing on their own, resulting in an actually usable bundle implementation. By default, the catalog pricing plugin falls back to summing bundled product prices.
- Add various loaders to optimize db requests and improve the overall performance of the system
- DocumentDB (FerretDB, Azure, AWS) compatibility mode: Use `UNCHAINED_DOCUMENTDB_COMPAT_MODE` to disable $text indexes and $search queries.
- Improve docs
- Add filters to `Query.orders` and `Query.ordersCount` to filter by payment and delivery providers (`paymentProviderIds`, `deliveryProviderIds`) and date range (`dateRange`)
- Allow to call `Query.deliveryInterfaces`, `Query.paymentInterfaces`, and `Query.warehousingInterfaces` without a type parameter
- Add support for SMS providers BudgetSMS and Bulkgate next to Twilio on our privacy-focused mission to always support European alternatives.
- Add `productTags`, `assortmentTags` & `userTags` field in `shopInfo.adminUiConfig` that will return existing tags used for products, assortments & users and can also be customized to include default tags using `UNCHAINED_ADMIN_UI_DEFAULT_PRODUCT_TAGS` and/or `UNCHAINED_ADMIN_UI_DEFAULT_ASSORTMENT_TAGS` and/or `UNCHAINED_ADMIN_UI_DEFAULT_USER_TAGS`.
- Add option to configure `adminUiConfig.customProperties` through `UNCHAINED_ADMIN_UI_CUSTOM_PROPERTIES` env in addition to platform configuration option that accepts a json file
- Add option to configure `adminUiConfig.singleSignOnURL` through `UNCHAINED_ADMIN_UI_SINGLE_SIGN_ON_URL` env in addition to platform configuration option
- Add `tags` filter option to `Query.users` and `Query.usersCount`
- MCP and AI server packages (`@modelcontextprotocol/sdk`, `ai`) are now optional peer dependencies

## Patch
- Update to ESlint 9
- Use @scure packages to reduce dependency hell around cryptography
- Remove the 'twilio' dependency (> 5mb) with a single native fetch call to the Twilio API 🤪
- Improve style of typescript definitions
- Fix Types not published to docs.unchained.shop
- Fix Fastify handler to upload temp files
- Fix localeContext not returning the correct region #649

# Unchained Engine v3.1

## Minor
- Platform: Add OIDC Connect Support to Admin UI with `singleSignOnURL` configurability
- Platform: Improve Typing for Boot Code
- API: Expose `externalLinks` and `singleSignOnURL` in `ShopInfo`
- Logger: Reducing Logging to show important events only
- Plugins: Update Stripe
- Examples: Add unified OIDC example with working Keycloak and Zitadel configs

## Patch
- Fix Cart Migration Regression
- Fix Bulk Import Regression
- Fix `ProductCatalogPrice` still had an _id
- Fix Magic Key not considerin the root obj in roles

# Unchained Engine v3.0 ("Odi")

We are thrilled to announce Unchained Engine v3.0, 5 years after the first version. We started with an overloaded framework approach using Meteor and gradually removed dependency by dependency, getting closer to the metal and in-line with today's standards. Unchained Engine...
- ...is 100% ESM and self-hosted
- ...loves WebCrypto, Fetch API, WebPush, URL, WebAuthn, oAuth
- ...runs on Bun, Node.js and Serverless frameworks.
- ...doesn't use ORM systems; can leverage the db driver to it's fullest potential 😉
- ...hates federated graphs; is fast 😉
- ...loves developers and hates "customizing"; is super extensible and un-oppinionated about your project 🥸

Besides the ideology about the technical stuff, it basically provides all the GraphQL API's you need to build a modern Web-Shop, Ticketing System.

## Ticketing
I don't know if you have heard it but there is a new package "ticketing". It allows self-hosted ticketing with Apple Wallet and PDF Printing...

## Removing the Auth Fat
We experienced feature creep in the authentication part of Unchained and suddenly woke up to homemade implementations of Two-Factor Auth via TOTP, WebAuthn, oAuth, Impersonator features etc. Many solutions like Zitadel, Keycloak, Auth0 etc. solve that just perfect and keep up with the ever increasing complexity of auth mechanisms. At the same time, core-accountsjs depends on a package called accountsjs which is unmaintained and uses a conflicting old mongodb driver.

That's why we have decided to remove various auth features that are better solved through Identity Management systems and migrate to passport.js which is also ESM now. That opens the door to complex login methods like OpenID Connect through the community of passport.js.

We will keep supporting the following auth-strategies out of the box that we consider widely known web standards:
- E-Mail/Username & Password
- WebAuthn (Passkeys)
- Access Tokens

## Service Layer Refactoring
When we first started with the module approach, cross-module functions like the checkout were using functions of each other, creating bi-directional dependencies that were hard to manage. With the newest release, we have moved out all bi-directional function calls into the `core` umbrella package.

We got rid of about 1'000 lines of code doing that and dramatically reduced complexity across the platform. `context.services` now houses all those methods and the core modules are cleanly separated mainly doing DB abstraction work.

## Bye bye Apollo Server
We switched over from Apollo Server to GraphQL Yoga. It's just better in all ways possible. Okay, thanks, bye. Checkout the kitchensink or example projects to see how you can switch over or consult the [Migration Guide](./MIGRATION.md).

## Better Typescript Support
Removed `@unchainedshop/types`. All types needed are now coming directly from the corresponding packages which leads to clearer intents and types beeing more strict and in sync with the actual code. This has a massive impact on custom backend code. Please check the [Migration Guide](./MIGRATION.md) for further instructions besides that.

## Massive Performance Improvements & Experimental Fastify Support
Queries involving catalog and products are now approximately **3 times faster** due to improved usage of caching, dataloader techniques and less db roundtrips in general.

Checkouts are about **2 times faster**, too.

With the new (still experimental) Fastify and Bun support, we further increased baseline query response times everywhere (checkout the minimal example).

Along the way we thought it would be nice to remove about 100 NPM module dependencies, so we did that, too. Oh my god yes.

## BREAKING API CHANGES
Behavioral Change: Cart total are now null if there is no item in the cart and needs to be defaulted to an amount of 0 by the frontend. The reason for this change is that a free position could still have delivery or payment fees based on the article. So in order to communicate that to the frontend, we can't price an order when we don't know what is beeing ordered. As orders without a price can't be checked out it makes that clear to the client, too.

- `Price._id` **removed** (this only caused problems with caching behavior and added weight to the code)
- `Stock._id` **removed** (this only caused problems with caching behavior and added weight to the code)
- `Dispatch._id` **removed** (this only caused problems with caching behavior and added weight to the code)
- `PriceRange._id` **removed** (this only caused problems with caching behavior and added weight to the code)
- `Mutation.loginWithOAuth` removed
- `Mutation.linkOAuthAccount` removed
- `Mutation.unlinkOAuthAccount` removed
- `Mutation.logoutAllSessions` removed
- `Mutation.buildSecretTOTPAuthURL` removed
- `Mutation.enableTOTP` removed
- `Mutation.disableTOTP` removed
- `Mutation.impersonate` removed
- `Mutation.stopImpersonation` removed
- `Mutation.updateUserAvatar` removed, use PUT upload
- `Mutation.addProductMedia` removed, use PUT upload
- `Mutation.addAssortmentMedia` removed, use PUT upload
- `Mutation.loginWithPassword` parameters changed: `plainPassword` → `password`, `totpCode` removed, `password` is now required
- `Mutation.createUser` parameters changed: `plainPassword` → `password`
- `Mutation.changePassword` parameters changed: `oldPlainPassword` → `oldPassword`, `newPlainPassword` → `newPassword`
- `Mutation.resetPassword` parameters changed: `newPlainPassword` → `newPassword`
- `Mutation.enrollUser` parameters changed: `plainPassword` → `password`
- `Mutation.setPassword` parameters changed: `newPlainPassword` → `newPassword`
- `Mutation.logout` no longer accepts `token` parameter
- `Mutation.addMultipleCartProducts` return type changed from `[OrderItem]!` to `Order!`
- `Mutation.removeUser` new optional parameter `removeUserReviews: Boolean`
- `Mutation.createProduct` parameters changed: new optional `texts: [ProductTextInput!]` parameter, `CreateProductInput.title` removed
- `Mutation.updateProductTexts` parameters changed: uses `ProductTextInput` instead of `UpdateProductTextInput`
- `Mutation.updateProductMediaTexts` parameters changed: uses `ProductMediaTextInput` instead of `UpdateProductMediaTextInput`
- `Mutation.createProductVariation` parameters changed: new optional `texts: [ProductVariationTextInput!]` parameter, `CreateProductVariationInput.title` removed
- `Mutation.updateProductVariationTexts` parameters changed: uses `ProductVariationTextInput` instead of `UpdateProductVariationTextInput`
- `Mutation.createProductVariationOption` parameter changed from `CreateProductVariationOptionInput!` to `option: String!`, new optional parameter `texts: [ProductVariationTextInput!]`
- `Mutation.createAssortment` parameters changed: new optional `texts: [AssortmentTextInput!]` parameter, `CreateAssortmentInput.title` removed
- `Mutation.updateAssortmentTexts` parameters changed: uses `AssortmentTextInput` instead of `UpdateAssortmentTextInput`
- `Mutation.updateAssortmentMediaTexts` parameters changed: uses `AssortmentMediaTextInput` instead of `UpdateAssortmentMediaTextInput`
- `Mutation.createFilter` parameters changed: new optional `texts: [FilterTextInput!]` parameter, `CreateFilterInput.title` removed
- `Mutation.updateFilterTexts` parameters changed: uses `FilterTextInput` instead of `UpdateFilterTextInput`
- `Mutation.createFilterOption` parameter changed from `CreateFilterOptionInput!` to `option: String!`, new optional parameter `texts: [FilterTextInput!]`
- `Mutation.createWebAuthnCredentialCreationOptions` return type changed from `JSON!` to `JSON` (nullable)
- `Mutation.createWebAuthnCredentialRequestOptions` return type changed from `JSON!` to `JSON` (nullable)
- `Query.impersonator` description changed (returns impersonator of currently logged in user)
- `LoginMethodResponse.token` **removed, use server-side cookies or access-keys**
- `LoginMethodResponse.id` **removed, uses _id now like all other entities**
- `Shop.oAuthProviders` removed
- `User.isTwoFactorEnabled` removed
- `User.oAuthAccounts` removed
- `AssortmentMediaTexts.locale` type changed to Locale from String
- `AssortmentMedia.file` optional, required before
- `AssortmentTexts.locale` type changed to Locale from String
- `FilterTexts.locale` type changed to Locale from String
- `ProductVariationTexts.locale` type changed to Locale from String
- `ProductMediaTexts.locale` type changed to Locale from String
- `ProductTexts.locale` type changed to Locale from String
- `UserLoginTracker.locale` type changed to Locale from String
- `UserLoginTracker.remotePort` type changed from String to Int
- `Media.url` optional, required before
- `ProductMedia.file` optional, required before
- `CreateCountryInput.defaultCurrencyId` deprecated field removed (use `defaultCurrencyCode`)
- Input types renamed: `UpdateProductTextInput` → `ProductTextInput`, `UpdateProductMediaTextInput` → `ProductMediaTextInput`, `UpdateProductVariationTextInput` → `ProductVariationTextInput`, `UpdateAssortmentTextInput` → `AssortmentTextInput`, `UpdateAssortmentMediaTextInput` → `AssortmentMediaTextInput`, `UpdateFilterTextInput` → `FilterTextInput`
- All text input types: `locale` field type changed from `String!` to `Locale!`
- New mutation: `Mutation.removeUserProductReviews(userId: ID!): Boolean!`
- New query: `Query.tokensCount(queryString: String): Int!`
- `Query.tokens` new optional parameter `queryString: String`
- `@cacheControl` directive simplified, removed `inheritMaxAge` option

## Major
- Drop support for Node.js <22.x
- Drop Amazon Document DB compatibility mode because it's not needed anymore with 5.0
- Auth: Removed `core-accounts`, migrated some settings partially to user settings (removed sendVerificationEmailAfterSignup, introduced new validation functions)
- Auth: Introduce default password rules (min. 8 chars)
- Auth: Drop 2FA support (if you need special authentication strategies, use a passport or fastify plugin)
- Auth: Drop oAuth support (if you need special authentication strategies, use a passport or fastify plugin)
- Core: Removed `@unchainedshop/types` package - types are now in their respective packages (e.g., `import { Order } from '@unchainedshop/core-orders'`)
- Core: 99% of all Director's and Adapters have a new home in `@unchainedshop/core`, so for ex. `import { IPaymentAdapter } from '@unchainedshop/core-payment';` becomes `import { IPaymentAdapter } from '@unchainedshop/core';`
- Core: Removed `core-messaging` package - messaging functionality simplified
- Core: The order module function `initProviders` has been moved to order services renamed as `initCartProviders`
- Core: The order module function `updateCalculation` has been moved to order services
- Core: The order module function `invalidateProviders` has been removed, the caller now uses the new `findCartsToInvalidate` to get the list of carts and then calls the new updateCalculation service
- Core: `modules.orders.pricingSheet`, `modules.orders.positions.pricingSheet`, `modules.orders.delivery.pricingSheet`, `modules.orders.payment.pricingSheet` removed - import PricingSheet functions from `@unchainedshop/core` directly
- Core: `modules.accounts.*` functions moved to `modules.users.*` (findUserByEmail, setUsername, createUser, etc.)
- Core: Many module functions moved to new services layer (`context.services`). See MIGRATION.md for full list.
- API: Add built-in Fastify support
- API: Add built-in Yoga support (we are going to deprecate Apollo Server starting from 4.x)
- API: `startPlatform` options: `accounts` renamed to `users`
- Platform: Removed `withAccessToken()` context helper - access tokens handled internally
- Platform: Removed sugar connectPlatformToExpress4 to save dependencies when running in no-express env, use `import { connect } from '@unchainedshop/api/express/index.js'` now.
- Plugins: Plugin presets restructured - use `@unchainedshop/plugins/presets/all.js` for modules and `@unchainedshop/plugins/presets/all-express.js` or `all-fastify.js` for HTTP handlers


## Minor
- Improved cookie handling
- API: Extend `Query.users` to accept additional filter options `emailVerified` & `lastLogin`
- Plugins: Add AWS Event Bridge Plugin for Serverless Mode
- Update Stripe


# Unchained Engine v2.14

## Minor
- API: Extend `Mutation.confirmOrder` and `Mutation.rejectOrder` with a comment field. Allows to provide arbitrary data like a rejection reason that you can use in messaging.
- API: Change argument format of `Query.workStatistics`, `Query.eventStatistics` & `Query.orderStatistics` from `from`/`to` to `dateRange` of type `DateFilterInput`
- API: `Product.simulatedPrice` now accepts an optional configuration so you can also provide arbitrary configs to simulate prices
- API: New Queries have been added to gather basic statistical data: `Query.eventStatistics`, `Query.orderStatistics`, `Query.workStatistics`.
- API: Add `Mutation.invalidateToken` to manually mark a token as invalidated
- API: Add `Query.tokens`, `TokenizedProduct.tokens` and `Order.tokens` to get all tokens or tokens related to entitites based on permission. 
- API: Extend `Token` with new fields: `isInvalidateable`, `accessKey`, `invalidatedDate`, `expiryDate`.
- API: `Query.orders` and `User.orders` now accept a parameter `status` to filter by order status
- `setLoginToken` has been changed slightly and needs to have `res` supplied as first param
- Add new events `TOKEN_OWNERSHIP_CHANGED` and `TOKEN_INVALIDATED`
- The order deliveries module now exports `activePickUpLocation` to easily get the current pick up location
- The locale-context has been refactored completely, allowing unchained to properly cache country and currency detection based on a combination of user/http-headers
- Extend bulk import with a new option `updateShouldUpsertIfIDNotExists` that does what it says it does ^^
- Remove `lru-cache` for texts because that is beeing done by Apollo Cache
- Add new `ticketing` package that allows to extend an Unchained project with Event Ticketing

## Patch
- Unchained now clears an invalid cookie automatically by setting set-cookie with empty value
- Fix `confirmed` & `rejected` Date beeing set when an order has been rejected, now we only set `rejected` in the rejection case :S. Although the bug seems critical, it only had effects on aggregations and custom code.
- Fix `externalLinks` crashing
- Fix a regression not calculation the split amount correctly for Datatrans
- Fix Stripe descriptor and descriptor prefixes
- Generally improve performance for queries and mutations across the whole API
- Improve various Typescript annotations


What's next? Checkout Milestone 3.1 on Github. https://github.com/unchainedshop/unchained/milestone/6

# Unchained Engine v2.13

## Minor
- Add `Query.validateVerifyEmailToken` that can be used to verify if a token is valid for use when verifying email
- Add `Query.validateResetPasswordToken` that can be used to verify if a token is valid for use on password reset request
- Re-Scheduling Bahvior of auto-scheduled work has been refined (https://github.com/unchainedshop/unchained/issues/565) and the GraphQL API now contains "Work.autoscheduled" in order for the Admin UI to display auto-scheduled work.
- Add `Query.validateVerifyEmailToken` that can be used to verify if a token is valid for use when verifying email
- Add `Query.validateResetPasswordToken` that can be used to verify if a token is valid for use on password reset request
- Added Payrexx plugin
- Changed the way order events work to fix a longstanding bug with double-messaging due to webhooks getting called in-flight. This affects ORDER_CHECKOUT, ORDER_CONFIRMED, ORDER_REJECTED & ORDER_FULLFILLED: Now the updated order is beeing emitted together with a new property "oldStatus" containing the previous order status. Also, order messaging module functions have been removed from `core-orders` and are now privately setup in `setupTemplates` @ platform.

## Patch
- Allow CORS for upload handling
- Fix avatar upload in PUT mode

# Unchained Engine v2.7

## Minor
- Mutation `signPaymentProviderForCheckout` does not require an orderPaymentId anymore, it will try to sign the currently selected paymentProvider of the cart if left undefined. This will allow doing 1 request (multi mutation) checkouts in certain configurations.
- Improve discount types
- Extend the functionality of the default `product-discount` plugin so it's universally usable for different kind of product discounts

## Patch
- Fix a case with `order-discount` and `order-items-discount` plugins not appropriately applying a rate to payment and delivery fees

# Unchained Engine v2.6

## Minor
- Add `shop.unchained.pricing.order-round` order price rounding plugin
- Remove obsolete internal `addRoles` from users
- Utility functions have been moved `generateDbFilterById`, `buildSortOptions` and `generateDbObjectId` from `@unchainedshop/utils` to `@unchainedshop/mongodb`;
- Protect `upsertLocalizedText` in the core packages products, filters & assortments. Forces the developer to use updateTexts or equivalent functions. This is the first step with the goal to move all localized texts to it's appropriate root documents in order to reduce roundtrips to the db.
- Remove events `PRODUCT_UPDATE_VARIATION_TEXTS`, `PRODUCT_UPDATE_TEXTS`, `FILTER_UPDATE_TEXTS`, `ASSORTMENT_UPDATE_TEXTS` (triggered for every product when text changes)
- Add new events `PRODUCT_UPDATE_VARIATION_TEXT`, `PRODUCT_UPDATE_TEXT`, `FILTER_UPDATE_TEXT`, `ASSORTMENT_UPDATE_TEXT` (triggered for every locale & product when text changes).
- The `_CREATE` events for products, filters and assortments are now triggered AFTER creating the initial text objects so that you can safely use both events to update texts in external systems.
- Add new worker configuration option `blacklistedVariables` that accepts array of variable names that should be removed from a job log data returned.
- Deprecated `APOLLO_ENGINE_KEY` from old apollo versions has been removed
- An undocumented worker internal event queue has been removed and new `events` have been added to support subscribing to `core-worker` events: `WORK_ADDED`, `WORK_ALLOCATED`, `WORK_FINISHED`, `WORK_DELETED`, `WORK_RESCHEDULED`

## Patch
- Fix payment credential signing procedures that depend on a userId
- Fix worker not cleaning regression
- Fix local-search plugin
- Fix WebAuthn plugin to not crash when https://mds.fidoalliance.org is not available for catalog download
- Typescript type improvements
- Remove dead code
- Bulk Importer now uses the files plugin underneath to store large bulk import payload files

# Unchained Engine v2.5

This small release improves impersonation and pricing, allowing for better support of e-commerce platforms that want to show net prices all along until the end.

## Minor
- Allow to configure an "environment" for stripe which allows to drop events coming to the the engine that are intended to land on another engine not causing false negatives in webhooks.
- Add Error Report job that sends failed work items to an E-Mail Address of choice defined by `EMAIL_ERROR_REPORT_RECIPIENT`
- Remove `mjml` templates because of excessive size of mjml dependencies. Here are the old ones: https://github.com/unchainedshop/unchained/tree/3fabb6cbe55682aa2ee69a246758a09db908fe26/packages/platform/src/templates
- Add support for net and gross calculation on order items and order totals: Added useNetPrice parameter to `OrderItem.total`, `OrderItem.unitPrice`, `Order.total`
- Add granular permissions and default allow rules for all mutations even the anonymous ones
- Add `Mutation.stopImpersonation` that will end an impersonated user account session and return back to the initial impersonator account.
- Add `Query.impersonator` that returns the currently impersonating user in an impersonation session, allowing the client to check if it's in impersonation mode
- Add `Product.reviewsCount`, `User.reviewsCount` & `User.reviews`
- Update `PRODUCT_UPDATE` event to contain the changed product too in the event
- Debounce EventListenerWorker triggered process of the queue to reduce load of Unchained when many items are rolled up

## Patch
- Bump various dependencies and remove more
- Fix landing page
- Fix heartbeat not logging the country context

# Unchained Engine v2.3

We have been working on reducing the bundle size lately and got rid of many third party dependencies. We will not stop here and continue that work. The ultimate goal is to make Unchained run on Deno natively. To achieve, we first have to make the core (`core-` packages) free of third party dependencies and free of Node package dependence and `api` basically only depend on Apollo.

## Minor
- Remove `renderMjmlToHtml` convenience method and pre-defined html templates because mjml is too heavy weight as a dependency and html e-mails cause more issues than they solve.
- Support `MINIO_UPLOAD_PREFIX` to specifiy subdirectory in bucket in front of all uploads
- Remove various dependencies from core packages.
- Make updating of token ownerships more performant
- Improve pricing types
- Support attachment preview in mail debug mode when using absolute file paths
- Update `mutation.impersonate` behavior to enable switching a session to an **impersonated** account and return to the **impersonator** account without the need to logout from the impersonated user account and login again to the initial user (**impersonator**).
Note: By default impersonation is only allowed to **ADMIN** user.
## Patch
- Fix an issue with order pricing
- Fix oder position removal issue #571
- Fix bookmark edge cases #564
- Fix an issue with filters not returned that are selected when they return 0 items
- Fix countryCode not returned in lastLogin field of User


# Unchained Engine v2.2

This release contains various bugfixes and improvements and it breaks various type imports because we are currently in the process of moving types to their respective npm modules.

## Minor
- Extended the input fn option of auto-scheduling `input` to expect a promise and also take the pre-calculated workData as input extending the possibilities to alter auto-scheduling behavior. #588
- Remove `autoSchedulingInput` because there is no obvious way this is helpful and it has never been used in known projects
- Move some platform types to platform package
- The platform option `workQueueOptions` has been extended to take a retryInput. The retryInput fn can be used to alter input into work when the work is beeing retried. This allows stopping retries. #588

## Patch
- Fix timeout field in worker's and types
- Fix mime-type resolves now based on http response in GridFS when downloading from an URL (fallback scenario #559).
- Fix worker not set automatically to the hostname, that was leading to stale external work jobs #561
- Fix reschedule did not cancel old schedules #562


# Unchained Engine v2.1

This release contains various bugfixes and improvements

## Minor
- Add `Mutation.processNextWork` to help trigger work from outside and removed `Mutation.doWork` (was not functional)
- Customize the Cookie Path with `UNCHAINED_COOKIE_PATH`
- Better Order Numbers with Hashid's that don't contain competitive 1,l,0 (O was already removed before)
- Improved logging for the work the queue
- Re-introducded corsOrigins adjustable through `connectPlatformToExpress4`

## Patch
- Fixed various typing bugs
- We found out that a later version of Node.js 16 also supports WHATWG fetch. So the Kitchensink has been made compatible with Node.js 16 again. https://nodejs.org/en/blog/release/v16.15.0/
- Mail Interceptor can now show some attachments
- Fixed double emitting ORDER_CHECKOUT even
- Fixed not running through customizable product validation fn at checkout
- Fixed a severe GridFS plugin bug that can lead to server crashes (DOS)
- Fixed ERC metadata not optional causing issues with traditional warehousing plugins

# Unchained Engine v2.0 ("Federer")

This is a major feature release bringing Web Authentication API, Web3 Login, Web Push API and Virtual Products including an NFT/Token Minting gateway to Unchained Engine. It's also the first version of Unchained Engine that can be extended to run on other Node.js frameworks than Express.

We are jumping on the ESM train and Unchained Engine 2.0 now requires Node 18+ and uses native fetch. This also breaks Meteor compatibility for the moment. The legacy example will be pinned to v1 for the moment. We will continue to push maintenance and small fixes to both release lines v1.x and v2.x.

## GRAPHQL API BREAKING CHANGES
- Tags are now always LowerCase and use an own scalar
- Order.documents has been removed because it was not used since 3 years
- The fields createdBy, updatedBy, deletedBy and authorId got removed completely from the database and the whole API surface, reasoning behind is that the value most of the time did not represent who actually did what and kept us back using the inner UnchainedCore as type. It just did not deliver on what it promised, it just added bloat. The only place where authorId is still used is in product reviews where users can add reviews and are actual authors of text.

## Major
- New built-in support for two standard W3C API's: Web Authentication API, Push API
- New Web3 Experimantal Features: NFT/Token Minting Plugins, Web3 Login through Metamask
- Unchained now uses Apollo Server 4.
- We have dropped `expressApp` and instead now export a new function `connectPlatformToExpress4`. That Express implementation can be looked up here and is still the default: https://github.com/unchainedshop/unchained/tree/master/packages/api/src/express. The new structure and internals allows somebody to wire the engine with a serverless/lambda environment or any other Node.js based framework.
- `@unchainedshop/plugins` now has a default export and an Express middleware setup function. Using those functions is dramatically simplifying batteries-included setups.  Checkout the kitchensink example's boot.ts which is now less than 60 lines of code. 
- Support out of the box server-side cookies for login and logout tokens when env `UNCHAINED_COOKIE_DOMAIN` is set. The cookie's name which by default is `unchained_token` can be overwritten by using env `UNCHAINED_COOKIE_NAME`. Unchained will still look for cookies even if the domain is not set but in that case the client has to take care of storing and sending the token.
- Extended users and accounts for WebAuthn standard.
- Added API mutations for the WebAuthn module: `Mutation.createWebAuthnCredentialCreationOptions`, `Mutation.createWebAuthnCredentialRequestOptions`,`Mutation.loginWithWebAuthn`,`Mutation.addWebAuthnCredentials`,`User.webAuthnCredentials`.
- A new product type `TokenizedProduct` has been added added that supports NFT's and other virtual products that have no physical representation. They are converted to tokens through a virtual warehouse once checked-out. 
- A new warehousing provider type `VIRTUAL` has been added that allows to define warehouses for virtual products. In the plugin implementation one can define what happens when a user buys a tokenized product thus what kind of tokens get emitted. Further, tokens support a concept we call "exportability" which allows to bridge an Off-chain token to an On-chain token.
- API has been extended to support the new tokenization concept: `User.tokens`, `Mutation.exportToken`, `Query.token`, `Mutation.updateProductTokenization`
- A new ERC Metadata Server is built into Unchained allowing to generate Ethereum compatible ERC-1155 and ERC-721 metadata JSON files for tokenized products.

## Minor
- Currencies now have a field `decimals` to define how many decimals are there. This is needed for general currency conversion between cryptocurrencies and Fiat and also helps to display the amount of arbitrary currencies better on frontends.
- The currency conversion plugin now depends on decimals and works across any currency pairs when there is conversion rates stored.
- Conversion rates are now fetched based on a regular job and not live when needed, this improves performance and stability
- There can now be more than 1 external job type
- The Cryptopay Plugin has been refactored from the ground up and various issues have been fixed

## Patch
- Further limited exposure of data and stacktrace in exceptions
- Fix file upload tests

### Introduction to WebAuthn

You can even register with WebAuthn, login with e registered device or add WebAuthn to an existing user. So get to know the concept, checkout https://webauthn.io

Registration Flow:
```
Added Mutation.createWebAuthnCredentialCreationOptions(username: String!, extensionOptions: JSON): JSON!
Mutation.createUser: added new input field webAuthnPublicKeyCredentials
```

Login Flow:
```
Added Mutation.createWebAuthnCredentialRequestOptions(username: String, extensionOptions: JSON): JSON!
Added Mutation.loginWithWebAuthn(webAuthnPublicKeyCredentials: JSON!): LoginMethodResponse
```

Device Management:
```
Added Mutation.addWebAuthnCredentials(credentials: JSON!): User!
Added Mutation.removeWebAuthnCredentials(credentialsId: ID!): User!
Added User.webAuthnCredentials: [WebAuthnCredentials!]!
```

# Unchained Engine v1.2

Unchained has been converted from Meteor atmosphere packages to ESM npm packages and is now compatible
with most recent Node.js versions and a broad range of builders and webservers like express.js, connect,
next, fastify. Switch even improved bootup performance of meteor apps by 2-3x in dev mode.

To show how that works, we have added a new example "kitchensink" which is a Express.js based Node.js 16
app in ESM mode.

## Breaking Changes

- To upgrade from meteor to NPM with your existing meteor app you will have to:

1. rename all imports prefixed with `meteor/unchained:` to `@unchainedshop/`, then import all the plugins
   from the new `@unchainedshop/plugins` package
2. add the packages to your app's package.json as dependencies
3. remove all unchainedshop atmosphere packages
4. forward the `WebApp.connectHandlers` to the `expressApp` field when starting the server

- `disableEmailInterception` is not available as option anymore, but you can still disable interception
  in development setting the environment variable `UNCHAINED_DISABLE_EMAIL_INTERCEPTION`
- All atmosphere packages have been transformed to npm packages, all plugins are now in a separate
  package `@unchainedshop/plugins`. Check out the kitchensink's boot.ts to see how to load them.
- The payment webhook endpoints changed from
  `/graphql/stripe, /graphql/apple-iap, /graphql/cryptopay, /graphql/postfinance-checkout, /graphql/cryptopay-pricing`
  to
  `/payment/stripe, /payment/apple-iap, /payment/cryptopay, /payment/postfinance-checkout, /pricing/cryptopay`
- Boilerplate has been removed because it was very outdated. A new create-unchained-app version which
  supports the kitchensink will follow suit.
- Controlpanel has been removed because Admin UI is not on-par and can be used by anyone through the new Sandbox App https://sandbox-v3.unchained.shop

## Minor
- [api] Add sort params to Query.orders, Query.quotations, User.orders, User.enrollments, User.quotations
- [docs] Add typedocs and fix controlpanel references
- [core] Improved types

## Patch
- [core] Fix TOTP high severity bug
- [core] Fix SSO with Unchained Cloud
- [core] Fix discount pricing calculation issues
- [core] Fix crash of findProductIds with assortmentId of non-existing assortment


# Unchained Engine v1.1

## Breaking Changes for Plugin Developers

- [core] Instead of `updateDelivery` and `updatePayment` we now have `updateContext` methods on
  order.delivery and order.payment modules respectively, consistent with the rest of the system.
- [core] Pricing Plugins now receive the ongoing director calculation as a sheet in the parameters
  instead of a function that returns a calculation array on the adapter itself, calls like
  `pricingAdapter.calculationSheet()` have to be migrated to `params.calculationSheet`. Else the
  resetCalculation has been moved to the sheet itself and it can take a calculationSheet to revert.
- [core] Discount `actions` in adapter and director now return a Promise to extend the possibility for
  discount plugins to do async work
- [api] `customFields` has been removed from the input field `UserProfileInput` and custom data has been
  moved internally on the user entity from `user.profile.customFields` to `user.meta`

## Minor

- [api] `query.events` is now extended with additional filter parameters `created` get events created
  after the provided event and the previous `selectTypes` field is changed to `types` and accepts array
  of event types. in addition it is now possible to `sort` the results any field on event type
- [api] A new input field `sort` has been added to many generel queries that return lists of something,
  for ex. Query.products
- [api] A new input field `queryString` has been added to many generel queries that return lists of
  something, with this change it's possible to search for an order number through Query.orders for ex.
- [api] new `mutation.updateUserProfile` is extended to accept new argument `meta` to store extra
  information of a user.
- [api] New default queries were added for all kind of "count" cases so you don't have to query a whole
  list just to get the amount of items, this can be quite helpful for pagination: `workQueueCount`,
  `assortmentsCounts`, `countriesCount`, `currenciesCount`, `deliveryProvidersCount`, `filtersCount`,
  `languagesCount`, `logsCount`, `ordersCount`, `paymentProvidersCount`, `productReviewsCount`,
  `productsCount`, `quotationsCount`, `subscriptionsCount`,
  `usersCount`,`warehousingProvidersCount`,`eventsCount`

## Patch

- [core] Improved Typescript Support
- [core] A bug has been fixed that accidentally made order positions immutable for further changes
- [core] A warehousing plugin now get's to know the actual warehousingProvider's ID
- [core] A bug that rendered the Bulk Importer unusable for product media changes has been fixed
- [api] Fix issue with schema not extendable due use of @deprecated on ARGUMENT_DEFINITION

# Unchained Engine v1.0 ("Maiglöggli")

This is our first major release, it covers all features needed to build highly flexible e-commerce
solutions for B2B and B2C cases. Unchained 1.0 is an almost complete rewrite from javascript to
typescript and is many ways breaking existing code based on the older versions. It's also a major step
toward a Meteor-free future of Unchained which will follow suit after this.

Our Roadmap ahead:

- Unchained 1.x (LTS, released until end of autumn, supported until end of 2023): Small continous
  non-breaking improvements to the current version, please see
  https://github.com/unchainedshop/unchained/issues?q=is%3Aopen+is%3Aissue+milestone%3Av1.1 to follow
- Unchained 2.0 (End of 2022): Complete Meteor-free and pure ESM-only version of Unchained Engine that
  runs on edge frameworks.

## Breaking changes

- [core] We have removed the Matomo tracker because it was not a plugin but rather an example of an event
  tracking implementation, it will be re-added later to a "recipes" docs page
- [platform, api, core] Refactor Unchained Engine's core with the goal to add typescript support, get rid
  of classes and reduce the usage of meteor package depedencies to a minimum. This leads to a completely
  new SW architecture. The event director and the databse are initialised in the platform and injected
  into the core modules and services. The modules provide a well-defined module API to manage the data
  and the custom services make use of the modules to fetch and manipulate.
- [core] `UNCHAINED_INVALIDATE_PROVIDERS` has been removed in order for an inverted
  `UNCHAINED_DISABLE_PROVIDER_INVALIDATION`
- [core] NEW core module `core-files` that uses [minio cloud object storage](https://min.io/) compatible
  with [amazon s3 cloud storage api](https://aws.amazon.com/s3/). This update provides a scalable files
  storage solution for all the projects that use it. All the previous file management APIs now use this
  module under the hood in addition there are few new endpoint added that support signed put url based
  upload namely `prepareUserAvatarUpload`, `prepareProductMediaUpload`, `prepareAssortmentMediaUpload`
  and `confirmMediaUpload` that can be used to generate signed PUT url for file upload. to learn more on
  how to use this module refer to [docs](https://docs.unchained.shop/). **All existing media's will not
  work anymore and need to be migrated by the developer.**
- [api] `Date` values that previously were returned as timestamps are now converted to UTC compliant with
  the date-time format outlined in section 5.6 of the RFC 3339 profile of the ISO 8601 standard for
  representation of dates and times using the Gregorian calendar to mitigate issues related to timezone.
  while mutations that passed timestamp value will not cause an issue, the frontend code that expects
  UNIX timestamp value for the `DateTime` value needs to be updated. this included but not only -
  `created`, `updated`, `deleted` values on all entities that previously exposed this fields -
  `order.ordered`, `order.confirmed` - `product.published` - `quotation.expires`, `quotation.fulfilled`,
  `quotation.rejected` - `subscription.updated`
- [core] Upgrade to new GraphQL multi-part standard with graphql-upload pinning to v12, please use the
  latest graphql-upload-client
- [core] Environment variables `LANG`, `COUNTRY` & `CURRENCY` have to be prefixed with `UNCHAINED_` to
  prevent a conflict that may occur with other systems environment variables.
- [core] upsertLocalizedText for products and assortments does not automatically change the slug anymore,
  explicitly set it by providing a slug property
- [core] Remove cron worker `@unchainedshop/core-worker/workers/cron`, use the interval worker instead
- [core] `cronText` has been removed from `configureAutoscheduling` in favor of `schedule`, `schedule`
  has to be a later.js compliant schedule definition. If you want to reuse the custom cronText define
  schedule like `later.parse.text('every 5 mins');` Likewise `autoSchedulingCronText` has been removed
  from subscription settings and replaced with `autoSchedulingSchedule`
- [core] `core-subscriptions` package is now obsolete and a new `core-enrollments` package with the same
  functionality has been added. This is to counterfeit problems with GraphQL Subscriptions from the spec.
- [api] The meta field has been removed, this will affect the following types that previously had a
  `meta` field
  ```
  Assortment.meta
  AssortmentProduct.meta
  AssortmentFilter.meta
  AssortmentLink.meta
  Media.meta
  Product.meta
  ProductReview.meta
  ProductReviewVote.meta
  Quotation.meta
  Subscription.meta
  SubscriptionDelivery.meta
  SubscriptionPayment.meta
  Order.meta
  OrderDelivery.meta
  OrderPayment.meta
  ```
- [schema] SPECIAL ATTENTION REQUIRED: `Money` type has been completely removed and was replaced with
  `Price`, this simplifies reading out prices but involves changing potentially a lot of FRONTEND CODE!.
  This change will affect the following types and any other type that has fields of this types

  ```
  ProductPrice.price
  ProductDiscount.total
  DeliveryFee.price
  Order.total
  OrderDelivery.fee
  OrderDiscountable.total
  OrderDiscount.total
  OrderItem.unitPrice
  OrderItem.total
  OrderPayment.fee
  ```

## Major

- [core] Bulk Importer now supports skipping the built-in cache invalidation run at the end by using
  `skipCacheInvalidation`
- [core] Bulk Importer now supports defining custom entities to sync
- [api] Product, Assortment & Filter texts are now loaded through a Dataloader which improves Performance
- [api] A new `RANGE` filter type has been added. A range filter parses filter query values differently
  in searchProducts than MULTI_SELECT and allows to do open-end filtering on decimal values by using `:`.
  As an example, `0:500` will match all option values between 0 and 500.
- [core] Assortment to Product Id cache now resides in a special collection to optimize performance and
  can be further customized to cache these caches in a custom cache module. See new settings in
  assortments: `setCachedProductIds` & `getCachedProductIds`
- [examples] Updated Meteor to latest version 2.4 from 2.2 for the minimal project (see
  https://docs.meteor.com/changelog.html#v2420210915)
- [api] Added support for Two Factor Auth with TOTP:
  ```
  Mutation.buildSecretTOTPAuthURL
  Mutation.disableTOTP
  Mutation.enableTOTP
  User.isTwoFactorEnabled
  ```
- [core] We have added a new Datatrans v2 plugin which is based on the new Datatrans JSON based API and
  allows advanced integration processes like marketplace fee splits and secure fields. Datatrans v2 will
  always use deferred settlement mode when possible, this makes it almost impossible to have the "order
  checkout failed but still charged" issue that was possible before depending on how the payment process
  was implemented client-side, leading to manual work and potential client frustration.
- [core] orderNumber, quotationNumber and enrollmentNumber generation can now be customized, see config
- [controlpanel] Now it's possible to add external links to an extended version of Unchained Admin UI or
  any other site you want to access through the `controlpanel` by providing JSON using the env
  `EXTERNAL_LINKS` variable inside `example/minimal`. The JSON to be provided has to be an array of
  external link definitions in the form of objects with href and title properties
  (`[{ href: string, title: string}]`). If an external link file object is found its content will appear
  in the top menu of the `controlpanel`
- [api] `query.productReviews` is extended to support searching/filtering with title or review and
  sorting all valid fields of product review.
- [api] New mutation `logoutAllSession` added that can be used to remove all tokens of current user
- [platform] Assortment bulk import updated to handle assortment media.
- [api,core] Add support for remotePort and userAgent in context and heartbeat #118
- [api,core,controlpanel] Users with admin roles can now search for specific orders by
  userId,orderId,orderNumber & status through the controlpanel #319
- [core] NEW core module `events` allows to listen to various elementary events and trigger custom code
  based on those. See the documentation here https://docs.unchained.shop/config/events/. We also provide
  two default event backend integrations, one for the local Node.js event emitter and one for Redis. In
  some cases you will only want to react to an event on a worker instance or even completely fire and
  forget and let another software pick up the events, for these cases we strongly suggest to use the
  Redis plugin. An additional MongoDB based event log is available through queries and can be inspected
  through the controlpanel. We will drop support for the MongoDB logging in the future so please make
  sure that you don't tail the Unchained Logs collection, consider migrating to `events` instead.
- [core] `simulatePriceRange` and `catalogPriceRange` helpers added that will return price range of
  products variations assigned for a particular configurable(proxy) product based on the parameters
  provided to them.
- [core] Now experimental it's possible to ensure users to always have a cart assigned to them by setting
  the module config option `ensureUserHasCart` on the orders module to true.
- [core] The query `workQueue` now allows to further narrow the result set based on a creation date range
- [api] We have added a special mutation called `pageView` that you can use to trigger server-side
  pageView tracking events. That way you can connect Unchained with Trackers like Google Analytics or
  Matomo in a private way without cookies.
- [api] New mutation.signPaymentProviderForCheckout to sign generic order payment directly
  (OrderPayment.sign still works but is marked deprecated and will be removed in future major releases)
- [api] three new fields added `ConfigurableProduct.simulatedPriceRange` ,
  `ConfigurableProduct.catalogPriceRange`, `SimulateProduct.leveledCatalogPrices`
  `PlanProduct.leveledCatalogPrices`
- [platform] Additionally related with the above feature it's possible to assign carts for all existing
  users in the system at boot time by passing `assignCartForUsers` boolean value to `startPlafom` or
  using the environment variable `UNCHAINED_ASSIGN_CART_FOR_USERS`
- [platform] You can now disable the invalidation of orders at boot time by passing `invalidateProviders`
  boolean value to `startPlafom` or using the environment variable
  `UNCHAINED_DISABLE_PROVIDER_INVALIDATION`. You can also control the max age so that very old carts are
  not invalidated forever with `providerInvalidationMaxAgeDays`.
- [core] It's is now possible to assign media files for assortments.
- [controlpanel] Assortment media upload, remove & reorder functionalities are available.
- [api] Added the following query and mutations that can be used to manage assortment medias

```
Query.translatedAssortmentMediaTexts
Mutation.addAssortmentMedia
Mutation.removeAssortmentMedia
Mutation.reorderAssortmentMedia
Mutation.updateAssortmentMediaText
AssortmentMediaTexts
AssortmentMedia
UpdateAssortmentMediaTextInput
ReorderAssortmentMediaInput
```

- [core] New module `products.prices.rates` for currency rates and a generic `ProductPriceRateConversion`
  plugin that consumes these rates.
- [core] New Cryptopay pricing and payment plugin to support the self-hosted, decentralized Crypto
  Payment Gateway for payments in BTC, ETH, and arbitrary ERC20 tokens.
- [core] New
  [PostFinance Checkout](https://www.postfinance.ch/de/unternehmen/produkte/e-commerce/postfinance-checkout-flex.html)
  payment plugin with support for deferred settlements and refunds.
- [api] New mutation `rejectOrder` and corresponding e-mail template `ORDER_REJECTION` to manually reject
  an order with status `PENDING`.
- [core] New
  [Worldline Saferpay](https://www.six-payment-services.com/de/site/e-commerce/learn-more/merchant.html)
  payment plugin.

## Minor

- [core] accountsjs's accountsPassword and accountsServer options can now be configured through the
  normal module configuration of unchained by providing `server` and `password` objects with options.
- [core] The logging of payment providers has been streamlined and is now more verbose by default to help
  track down payment issues
- [core] The password has been changed notify e-mail template is now available in English
- [docs] Improved documentation for orders, accounts, events, subscriptions and email-templating
- [examples] The minimal example now uses Meteor 2.2
- [examples] We created an experimental Matomo Tracker Plugin that is part of the minimal example
- [controlpanel] Fixed various issues, especially with loadMore behavior, user search and UX glitches
- [*] Various additional bugfixes and enhancements between the undocumented releases of 0.61.1 and
  0.61.19 mostly targeting bulk-import and accountsjs stabilization.
- [core] Update ostrio:files to 2.0.1 to mitigate various download issues
- [controlpanel] Find issues with assortment and order lists
- [controlpanel] Ambiguity of where to set environment variable is fixed. Now you can set environment
  related with the Unchained Admin UI at the root directory of `controlpanel` and environemt variables
  related with the engine under root directory of `minimal`.
- [controlpanel] Fix logout with server-side cookies
- [core] Fix issue with price id's beeing null (broke stuff that we didn't want to brake)
- [core] Fix an issue with scheduling jobs based on past or future dates
- [core] Improved Matomo tracker
- [docs] New Get Started Tutorial
- [examples] Seed delivery and payment providers based on environment variables
- [core] Extended events module to make it possible to transform context for specific needs
- [core] Reduce core-events logging verbosity
- [core] Upstream hotfixes from 61.x
- [core] Support for currencies that are based on a contract with the new `contractAddress` field for
  currencies. Used by the Cryptopay plugins to determine the supported ERC20 tokens.
- [core] New twilio plugin to send SMS.

# v0.61.1

This is a bugfix release based on learnings from upgrading client projects

## Breaking changes

- [api] Fix `logout` regression with not falling back to the current token when used without explicit
  token
- [core] `Users.createUser` now sends messages by default, you have to explicitly bail out by either
  providing an option `skipMessaging` to true or set the new `autoMessagingAfterUserCreation` module
  param of users to `false`. Take a look at your seed scripts.
- [platform] Certain fields like `emails` and `services` are now blocked from passing to
  `Users.createUser`. If you have used `emails` in `createUser` seeding before, use email. If you want to
  skip e-mail verification forcefully, use `initialPassword: true`. See the changes in the minimal
  example seed file to get a glimpse.

## Minor

- [examples] Fix minimal example not seeding
- [api] Fix children not receiving includeInactive
- [core] Fix core not receiving module configuration of users
- [core] Fix Assortments.sync always auto publishing all assortments
- [platform] Fix broken cart migration

# v0.61.0

This is a bugfix release based on learnings from upgrading client projects

## Breaking changes

- [api] Removes filterContext and evalContext
- [core] Enrollment E-Mails are sent automatically when `enrollUser` is used with an empty password

## Minor

- [api] Re-introduce `context` field to startPlatform, allowing access to the unchained context function
  so it's possible to adjust the Apollo Server context freely
- [core] Fix regression with forced sortKey parameters when modifying links, filters or products
- [core] Fix regression with enrollment of users triggering verification e-mail #307
- [core] Sends custom AccountsJs Hooks `LoginTokenCreated` and `VerifyEmailSuccess` to hook into E-Mail
  verification (re-enables features based on that prior Unchained < 0.61.0)

# v0.60.0

We are currently rebuilding parts of Unchained under the hood with a new code structure that helps
developers to easily add new resolvers and access the core API's through typescript types.

## Breaking Changes

- [platform] Account Action E-Mail templates now receive different actions than before, for ex.
  `verifyEmail` is now `verify-email`
- [api] `Mutation.setBaseLanguage` removed, base language now set through env `LANG`
- [api] `Mutation.setBaseCountry` removed, base language now set through env `COUNTRY`
- [api] `isBase` removed for countries and languages
- [api] Remove OTP based access to an order
- [core] `Filters.removeFilter` now returns id instead of object
- [core] Removed Assortment helpers `addFilter`, `removeFilter`, `searchProducts`
- [core] Removed Assortment Filter helper `assortmentFilter.filter`
- [core] `findProviderById` & `findReviewById` removed
- [core] You cannot `import '@unchainedshop/core-worker/plugins/heartbeat'` anymore without typescript
  package
- [api] NotFoundErrors have been removed from various queries which return an optional single entity,
  like Query.product(...): Product #299, affects `Query.country`, `Query.currency`,
  `Query.deliveryProvider`, `Query.filter`, `Query.language`, `Query.order`, `Query.paymentProvider`,
  `Query.product`, `Query.productCatalogPrices`, `Query.productReview`, `Query.quotation`,
  `Query.searchProducts (assortmentId)`, `Query.subscription`, `Query.user`, `Query.warehousingProvider`,
  `Query.work`

## Major

- [api] Add Assortment.childrenCount to get a number of child assortments
- [api] New Query.activeWorkTypes to query for all active work types without introspection
- [api] Support for Data Loader
- [api,bookmarks] The Bookmarks core module has been completely refactored, all business logic is now
  accessible through the Apollo GraphQL context
- [utils] Multiple functions have been moved to utils from core.
- [core] The "core" package now is an umbrella for all core modules and does not provide any other
  functions except for the function that loads all modules in order and ties together the typescript
  types
- [roles] Roles package got refactored only keeping a fraction of the previous APIs. We are currently
  rebuilding parts of Unchained under the hood with a new code structure that helps developers to easily
  add new resolvers and access the core API's through typescript types
- [api,core] Business logic and db calls are now wrapped in functions and moved from api to the core
  packages
- [pricing] New open-source pricing plugins:
  - - EUR catalog price auto conversion with ECB rates
  - - Crypto catalog price auto conversion with Coinbase rates
  - - Mercantile Rounding
- [payment] Our official Datatrans plugin now supports all different security modes for signing a
  transaction through env `DATATRANS_SECURITY` and `DATATRANS_SIGN2_KEY`. In the meantime Datatrans has
  released a new modern JSON based 2.0 API. Our Plugin still only supports the legacy API described here
  <https://docs.datatrans.ch/v1.0.1/docs/getting-started-home>

## Minor

- [docs] Added product pricing plugin documentation
- [controlpanel] Updated theming that better reflects our current CI/CD
- [controlpanel] New filters for the work queue to find jobs you're interested in
- [api] Existance checks are now beeing done with count instead of findOne to improve performance
- [api, pricing] Price simulating functions can now take a forced currency
- [tests] Index creation is now reused of example project instead of mocked in db setup

## Patch

- [accountsjs] Regression, default token expiration now after 30 days instead of 20 minutes
- [bulk] Regression, removal did not work

# v0.55.4

## Minor

- [api] Type Assertions (#273)
- Various other bugfixes: #232, #258, #277, #268, #261, #272

# v0.55.3

## Breaking Changes

- [users] enrollUser now supports hashed passwords and uses the existing password field for it

## Patch

- [controlpanel] Fix enrollUser and setPassword

# v0.55.1

## Minor

- [platform] If you used `user.setPassword` before, that function is now async and does not return the
  user object anymore
- [platform] If you used `Users.createUser` before, that function is now async
- [api] setPassword mutation now also supports plain passwords if needed.

## Patch

- [controlpanel] Fix bug in Currency edit form
- [controlpanel] Fix bug with Assortment list not showing the assortments

# v0.55.0

Attention: If you have used Meteor Accounts specific extensions to extend login functionalities for your
Unchained-based project, you will have to rewrite all code that depends on Meteor's accounts packages and
extend the functionality through accounts-js config, strategies and hooks
(<https://www.accountsjs.com/docs/introduction>).

Look for `Accounts.registerLoginHandler`, `Accounts.onLogin` or Meteor Accounts Password based features
like `Accounts.setUsername` or `Accounts.setPassword` to find out if you are affected.

## Breaking Changes

- [api] Auth-related Errors in signup, signin, lost password etc. have other Error Codes now. See
  https://www.accountsjs.com/docs/api/server/globals#enumerations for more information.
- [users] `addEmail` and `updateEmail` no longer send out email verification; you need to trigger the
  verification using `sendVerificationEmail` mutation.
- [users] `enrollUser` doesn't send out the enrollment email by default anymore. You need to trigger it
  using `sendEnrollmentEmail` mutation.
- [api] The functions `getConnection` and `callMethod` have been removed
- [api] `Mutation.resendVerificationEmail` has been renamed to `Mutation.sendVerificationEmail`
- [api] More specific exceptions when using wrong Id's
- [platform] New unchained instances now generate an admin user with an E-Mail of `admin@unchained.local`
  to solve various issues with frontends and services that don't accept addresses like `user@toplevel`.
  Also it's now very important to seed your database AFTER startPlatform.

You have to remove meteor's native accounts packages from the project to use the new unchained version:

```
meteor remove accounts-base accounts-password accounts-oauth
```

## Minor

- [users] `sendEnrollmentEmail` mutation is now available to trigger enrollment emails.
- [api] Enhanced Query.users which now allows to query for users with a fulltext search that takes E-mail
  addresses into account
- [api] Better integration tests that cover more business logic than before

## Patch

- [great-purge-of-meteor] Remove accounts-base and accounts-password from platform package
- [great-purge-of-meteor] Implement new accountsjs package
- [great-purge-of-meteor] Convert all authentication related mutations within
  `api/resolvers/mutations/accounts/loginWithPassword.js` to use accounts-js.
- [great-purge-of-meteor] Convert any Users collection helpers to use accounts-js.
- [api] Fixed an issue which prevented Query.subscription from working at all
- [assortments] Fixed an issue that resulted in totally wrong breadcrumbs in some special edge case
  (assortmentPaths)

---

# v0.54.1

## Patch

- [platform] Fix importing bulk assortments should remove old links
- [pricing] Fix critical issue with discounts resolving to a total cart value of 0

# v0.54.0

## Minor

- [logger] Support for JSON Logging through UNCHAINED_LOG_FORMAT=json
- [api] Larger body limit for the new Bulk Import API

---

# v0.53.2

## Minor

- [core] Compound indexes for text entities

## Patch

- [api] Fix rare case where MESSAGE work type lead to an exception

---

# v0.53.2

Hotfix for broken product text editing through controlpanel

## Minor

- [cp] Update deps
- [docs] Add API Reference

## Patch

- [api] Fix updateProductText not updating text

---

# v0.53.1

Minor tweaks and fixes

## Breaking Changes

The new experimental Bulk Import API allows to import a big list of entities (filters, assortments &
products) at the same time.

## Minor

- [cp] You can now search for users #242
- [payment] New Plugin: Bity (<https://bity.com>)
- [payment] New Plugin: Stripe Legacy Charges
- [api] You can now store arbitrary data when using markPaid
- [api] Add a new field Product.defaultOrderQuantity
- [api] Also support "token" in cookies instead of only meteor_login_token

## Patch

- [great-purge-of-meteor] Remove dburles:factory
- [pricing] Fix currencyCode in pricing when using multiple currencies for the same country

---

# v0.53.0

This new Release is published along our new Documentation Page: <https://docs.unchained.shop>

Contributions by: @Mikearaya @harryadel @schmidsi @pozylon

## Breaking Changes

New Exceptions: A new exception handling #188 now consistently throws much more intelligent errors with
machine-readable error codes than before. This is potentially breaking if you were evaluating the errors
thrown in GraphQL Mutations and Queries before.

Datalayer changes: The following functions now require an authorId to work properly:

- Assortments.createAssortment
- assortment.addProduct
- assortment.addLink
- assortment.addFilter
- Products.createProduct
- product.addMedia (was userId before!)
- product.addMediaLink
- DeliveryProviders.createProvider
- PaymentProviders.createProvider
- WarehousingProviders.createProvider
- Filters.createFilter
- filter.upsertLocalizedText
- variation.upsertLocalizedText
- assortment.upsertLocalizedText
- productMedia.upsertLocalizedText
- product.upsertLocalizedText
- productVariation.upsertLocalizedText

New factory methods to create new Entities (please don't use Entity.insert anymore if you're writing sync
code!), they also require authorId now:

- Countries.createCountry
- Currencies.createCurrency
- Languages.createLanguage
- ProductVariations.createVariation
- ProductMedia.createMedia

Changes to Filter Plugins: The async method search on a FilterAdapter is now searchProducts (!).
Additionally it's possible to override full-text search of Assortments through searchAssortments.

## Minor

- [platform] Migration messages are now logged through logger
- [api] Query.assortments now additionally takes a list of tags and slugs
- [api] Added Query.searchAssortments
- [api] Rename Query.search to Query.searchProducts (Query.search still works but is marked deprecated)
- [api] Exception Handling #188
- [api] Extend Query.users with queryString, allowing to do fulltext searches on users as admin #228
- [core] Refactoring on the underlying Datalayer #190
- [core] It's now possible to control the tax categories for switzerland (mwst, see product-swiss-tax and
  delivery-swiss-tax plugins)
- [examples] Controlpanel Enhancements #162, #227
- [docs] Add Documentation Beta #205
- [docs] Add documenting comments to the GraphQL schema
- [ci] Added CodeQL Security Scanning #218
- [ci] More tests

## Patch

- [api] Fix edge case with Query.search when slugs is set to null
- [api] Fix privileges when using Mutation.updateProductReview, Mutation.answerQuotation,
  Mutation.removeBookmark, Mutation.addPaymentCredentials which were supposed to work as non-admin users
- [api] Fix float problem edge case with super long numbers in Money type
- [core] Fix Sort Order when Faceting #211
- [core] Fix Controlpanel Next.js Warnings #201 #209
- [core] Fix a Problem where Work Items are not retried after a Restart #200
- [core] Fix updateCart updating data that should not #198
- [core] Fix slugs regeneration when title is updated #194
- [core] Great Purge of Meteor: Removed aldeed:index #216
- [core] Fix setting the FILE_STORAGE_PATH through env variable for files
- [core] Fix order discounting when multiple discounts are active at the same time
- [examples] Minimal: Upgrade to Meteor 1.11.1 #206
- [examples] Controlpanel: Upgrade to Apollo Client 3 #206

---

# v0.51.0

Contributions by: @harryadelb, @Mikearaya & @pozylon

## Breaking Changes

We will rename all unchained core specific env variables and prefix them with UNCHAINED\_ in the future,
for now:

- [api] Siblings return only active products by default now
- [payment] The existing Stripe v1 plugin has been removed because it was unsafe to use and depended on
  an old API
- [messaging] The architecture of the messaging core plugin has been completely revamped, also the
  default notification e-mail templates are now loaded as part of the platform package reducing the
  boilerplate code needed when bootstrapping a fresh Unchained project. For example the send-mail
  delivery provider cannot be used anymore due to refactoring of the messaging system. There is a new one
  ("send-message") that needs to be used for this case.
- [api] assignments behaves now exactly the same as products, returning only assignments with active
  products if not specified explicitly with includeInactive = true

## Minor

- [api] Product.siblings now support a parameter "includeInactive" to return inactive products (same like
  for Assortment.products & search)
- [filters] Search now supports a new parameter "ignoreChildAssortments". When activated it will only
  consider directly linked products for search, ignoring sub-assortment products.
- [messaging] New Messaging (#163)
- [filter] The filter plugins are now also called when the queryString is empty, allowing cases like
  user-specific hiding or showing of products system-wide
- [cp] It's now possible to search for products (#178 )
- [tests] Added a whole lot of integration tests (#177 , #176 , #175, #174)
- [api] Improve error reporting when id's (filters, products) don't exist when provided to a mutation
- [payment] Apple In-App-Purchase has landed, supporting stored credentials (#173)
- [payment] Stripe v2 has landed, supporting stored credentials (#179)
- [payment, delivery] Allow to further customize supported providers #161
- Improve performance by using lru-caches at bottleneck points throughout the system
- [worker] It's now possible to define an autoscheduling rule for jobs and the system automatically takes
  care of setting up the jobs

## Patch

- [examples] Fix a regression bug (simple-schema / seeds) when trying to start the minimal example the
  first time
- [ci] Skip caching in CI and dev
- [cp] Various small ui fixes
- [platform] Fixes carts on bootup when a delivery / payment provider is not valid anymore.
- [great-purge-of-meteor] Remove aldeed:index

---

# v0.48.0

## Breaking Changes

We will rename all Unchained core specific env variables and prefix them with UNCHAINED\_ in the future,
for now:

- The Environment variable DISABLE_WORKER has been renamed to UNCHAINED_DISABLE_WORKER
- The Environment variable WORKER_ID has been renamed to UNCHAINED_WORKER_ID
- The Environment variable WORKER_CRON_TEXT has been removed, provide `cronText` as option to
  startPlatform to configure, use your own env var if still needed.
- The Environment variable FIXTURES has been removed, we will remove the fixtures and faker helpers in
  the future.
- [platform] These 3 worker plugins are automatically loaded and started: EventListenerWorker,
  CronWorker, FailedRescheduler. Please remove the worker boot code from your project like this:
  <https://github.com/unchainedshop/unchained/commit/89278ce018bcc8ef5861e60f91cf5fde9d2caec9#diff-0f4e94ac3eacf892b0b4f09738a49635>
- [api] `getCart` now returns a promise
- [users] the `orders` helper now returns a promise
- [payment] Signature of sign changed slightly, takes transactionContext in first property
- [api] User.lastDeliveryAddress has been removed (was never implemented right)
- [payment] Signature of charge changed slightly, takes the order as order in first property

## Minor

- [subscriptions] Introduce Subscriptions Core Module: Please see PR #158
- [payment,user,subscriptions] Stored Credentials: The Payment and User modules have been enhanced to
  support storing payment credentials like creditcards, tokens or aliases used to do fast checkouts. PR
  #158
- [api] All product types now support siblings
- [payment] Datatrans plugin supports aliasing for subscriptions
- [worker] The worker now supports recurring jobs and exposes `configureAutoscheduling` that allows to
  run a specific plugin continously, first used by subscriptions generating orders at a specific rate
- [platform] startPlatform now supports module specific configuration
- [worker] Heartbeat worker supports waiting for a timeout before completion (helpful for integration
  tests)
- [examples] The Dockerfile in minimal now supports proper layer caching and speeds up builds in CI if
  supported by the CI system and the dependencies did not change.
- [assortments] The zipTree function of assortments can now be configured with
  `modules.assortments.zipTree`
- [delivery] It's now possible to customize the sort order of supported delivery providers
  `modules.delivery.sortProviders`
- [payment] It's now possible to customize the sort order of supported payment providers
  `modules.payment.sortProviders`
- [filters] Filters now fallback to no invalidation on startup if not configured
- [logs] Added an index on the created field for logs and also make the log collection expire with a
  MongoDB native feature (<https://docs.mongodb.com/manual/tutorial/expire-data/>). This should improve
  db log performance and disk usage

## Patch

- [api] Fixes removeDiscount regression crashing apollo
- [worker] Now experimental interval worker which does not depend on SyncedCron
- [examples] Various Fixes in Controlpanel
- [examples] Various console output and lint issues
- [tests] Fixed various tests
