# Unchained Engine v5.0 (Breaking Changes)

## Unreleased

### Security
- **A payment webhook releases a transaction only while it holds the order's checkout lock** (`@unchainedshop/core`): in alpha.15, a shopper who undid the cart change that made the Stripe webhook fail could check out with the same payment intent before the webhook refunded it, and the order was confirmed with a refunded payment.
- **Stripe refuses to confirm a refunded payment intent and releases one only once** (`@unchainedshop/plugins`): a refund leaves the intent `succeeded`, which confirmed the order; a second release of a refunded intent failed, so the webhook answered 500 and a rejection failed.
- **Datatrans confirms only authorized or settled transactions and releases only those of the order payment** (`@unchainedshop/plugins`).
- **A reimbursement code counts what it paid with the VAT of the discount** (`@unchainedshop/ticketing`): the usage summed only the net discount rows, so on taxable orders a code paid about 8 % more than its value.
- **Payrexx, Saferpay and PostFinance Checkout store the transaction id the provider reports, refuse to confirm a voided transaction, and release only the order payment's own** (`@unchainedshop/plugins`): `confirm()` returned `false` for a cancelled gateway or transaction, which confirmed the order without capturing.
- **The Datatrans webhook compares signatures in constant time and answers a malformed signature header with 403** (`@unchainedshop/plugins`).
- **The work queue obfuscates `code`, `text` and `html` by default** (`@unchainedshop/utils`): password reset, enrollment, verification and login links and login codes reached the `events` collection, `Work.input`, the MCP work tools and the event transports, so a role with `viewEvents`, `viewWorkQueue`, `viewWork` or `manageWorker` could request a password reset for any user, admins included, and read the link.

### Breaking
- **A delivery adapter that throws leaves the order confirmed with a `FAILED` delivery** (`@unchainedshop/core`, `@unchainedshop/core-orders`, `@unchainedshop/api`, `@unchainedshop/admin-ui`): the delivery was sent before the tokens, enrollments and quotations, so a throwing `send()` left a confirmed order without its tickets and failed the checkout or the payment webhook (#827). The delivery now runs last, a throwing `send()` sets the new `OrderDeliveryStatus.FAILED`, `deliverOrder` sends a `FAILED` delivery again and answers `OrderDeliveryFailedError` with the adapter's text in `extensions.detailMessage` when it fails again, and `orders`, `ordersCount` and the MCP order tools filter by `paymentStatus` and `deliveryStatus`, see MIGRATION.md.
- **External `EXPORT_TOKEN` workers set the new owner with `updateTokenOwnership`** (`@unchainedshop/api`, `@unchainedshop/plugins`): a WORK_FINISHED subscriber moved the token to the wallet after `finishWork`, so the worker never learned when that failed. The mutation `updateTokenOwnership(tokenId, walletAddress | userId)` needs `manageWorker`; `configureExportToken` is removed, see MIGRATION.md.
- **A token supply of `0` is sold out, `-1` has no limit** (`@unchainedshop/core-warehousing`, `@unchainedshop/ticketing`): a `protection.supply` snapshot of 0, e.g. an external quota that ran out, opened unlimited sales; the supply and capacity fields of the Admin UI and the ticketing plugin get an Unlimited checkbox, see MIGRATION.md.
- **The date scalar is `DateTimeISO` in the SDL too** (`@unchainedshop/api`, `@unchainedshop/ticketing`): the schema declared `DateTime`, while introspection and client operations used `DateTimeISO`; custom `typeDefs` switch to `DateTimeISO`, see MIGRATION.md.
- **A catalog price states `isTaxable`** (`@unchainedshop/api`, `@unchainedshop/core`, `@unchainedshop/core-products`, `@unchainedshop/ticketing`, `@unchainedshop/admin-ui`): `updateProductCommerce`, the ticket price inputs, the bulk import, the MCP product tools and the Admin UI price import reject a price without it, because an omitted `isTaxable` sold the product tax-free without a warning (#726). `isNetPrice` defaults to `false` (gross), a migration stores `false` for the missing flags of stored prices, and a new price row in the Admin UI starts taxable, see MIGRATION.md.
- **Ticket PDFs and wallet passes render on demand and stay cached until their ticket changes** (`@unchainedshop/ticketing`, `@unchainedshop/core`, `@unchainedshop/platform`): every download rendered the PDF, the Google link or a new Apple pass file, which also pushed all devices of the pass, and event subscribers re-rendered Apple passes in every process. Renders are kept in the file storage, referenced from `ticket_renders` with a fingerprint of the ticket data and `rendererVersion`, redemptions and cancellations add a `REFRESH_WALLET_PASSES` work that pushes Apple devices and renders saved Google objects again, device registrations move to `ticket_wallet_passes`, and plugin module factories get the `migrationRepository`, see MIGRATION.md.

- **GraphQL money amounts are `SafeInt`** (`@unchainedshop/api`, `@unchainedshop/ticketing`): `Int` stopped at 2,147,483,647 minor units, about 2.1 units of a currency with 9 decimals; `Price.amount`, the catalog price inputs and outputs and the ticket price and sales report amounts take signed integers up to ±(2⁵³−1), see MIGRATION.md.
- **The worker adds the retries of failed work, once per failed attempt** (`@unchainedshop/core`, `@unchainedshop/core-worker`, `@unchainedshop/platform`, `@unchainedshop/api`, `@unchainedshop/admin-ui`): `finishWork` finishes allocated work only once, and after each run over the work queue the worker adds a retry for each failed work with `retries` left and sets its `retries` to 0, so a crash, a failure finished on an instance without worker, two concurrent finishes or a broadcasting event transport no longer lose or double a retry. `Work.retryOf` links a retry to the failed attempt, and `originalWorkId` (`Work.original`) of a retry is no longer the id of the work it retries. `workQueueOptions.transformRetry` moves to `options.worker.transformRetry` and `FailedRescheduler` is removed, see MIGRATION.md.
- **A production with valid tickets for dates to come cannot be unpublished** (`@unchainedshop/ticketing`): the gate admits only tickets of published dates, so unpublishing a production to stop its sales locked out everyone who had bought a ticket; `unpublishTicketProduction` now fails with `InvalidTicketProductionError` until those dates are over or cancelled, see MIGRATION.md.
- **`exchangeTickets` keeps the category of the tickets** (`@unchainedshop/ticketing`): it moved tickets to any other product of their production, also to another category on the same date, so an adult ticket became a child ticket at the price paid for it; the target is the same category on another date, see MIGRATION.md.
- **Ticketing mutations change a production and its dates, product mutations only the product** (`@unchainedshop/ticketing`, `@unchainedshop/admin-ui`): the ticketing plugin no longer subscribes to the product events. `updateTicketProduction` and the new `prepareTicketProductionMediaUpload`, `reorderTicketProductionMedia` and `removeTicketProductionMedia` update the dates, and the production editor saves with them through the new `updateTexts`, `addMedia`, `reorderMedia` and `removeMedia` props of `ProductTextsForm` and `ProductMediaForm`; changes through the core product mutations need `syncTicketProduction`, see MIGRATION.md.
- **`addCartDiscount` errors carry their name in `extensions.code`** (`@unchainedshop/api`): `createError` let a `code` detail overwrite the error name, so `OrderDiscountCodeNotValidError` and `OrderDiscountCodeAlreadyPresentError` answered the entered code, which they no longer return, see MIGRATION.md.
- **The payment sign mutations keep the message of `OrderPaymentConfigurationError` and pass the provider's in `extensions.detailMessage`** (`@unchainedshop/api`): `signPaymentProviderForCheckout` and `signPaymentProviderForCredentialRegistration` replaced the message with the provider's, unlike `checkoutCart`; a payment provider throws messages that are fine to show, see MIGRATION.md.
- **The ticketing production services throw `INVALID_TICKET_PRODUCTION` for any invalid input** (`@unchainedshop/ticketing`): `INVALID_TICKET_PERFORMANCE`, `INVALID_TICKET_PRICE`, `INVALID_TICKET_CATEGORY_CODE` and `INVALID_TICKET_CATEGORY` are gone. The mutations answer the same codes as before with the message of the error class; `InvalidTicketProductionError` and `TicketExchangeInvalidError` keep the reason the service gives.
- **`cancelTicket` and `exchangeTickets` answer a redeemed ticket with `TicketAlreadyRedeemedError`, like `scanTicket`** (`@unchainedshop/ticketing`): `TokenAlreadyRedeemedError` is gone, and `exchangeTickets` refuses a cancelled ticket with `TicketCanceledError` instead of calling it redeemed, see MIGRATION.md.
- **The Redis event transport and the Redis cache put the prefix and the database into their channel names** (`@unchainedshop/plugins`, `@unchainedshop/cache`): pub/sub ignores the database number, so environments sharing a Redis server received each other's events and cache invalidations; the channels are `<prefix><database>:<event>` and `<prefix><database>:invalidations`, `RedisEventEmitter({ client, prefix })` replaces the client factory argument, and `createRedisCache` takes `prefix` instead of `keyPrefix`.

### Fixed
- **The MCP order tools filter by order status** (`@unchainedshop/api`): their `status` filter offered `SHIPPED`, `DELIVERED` and `CANCELLED`, which no order has, so such a filter returned nothing; it takes `PENDING`, `CONFIRMED`, `FULFILLED` and `REJECTED`.
- **`modules.orders.findOrders` and `count` apply the provider filters** (`@unchainedshop/core-orders`): they ignored `paymentProviderIds` and `deliveryProviderIds`, which only the `orders` and `ordersCount` resolvers resolved, so other callers got the orders of every provider.
- **A login merges a guest cart only while it holds the guest cart's checkout lock** (`@unchainedshop/core`): a guest who logged in during their checkout could move the cart's positions and seat reservation into their user cart after the order was placed, so the order was confirmed without positions or the seat was sold twice.
- **Every cart calculation moves the cart's `updated`** (`@unchainedshop/core`): the calculation was stored only when it differed, so `updateCart` without arguments left `updated` of a cart without taxes unchanged; storefronts use it to refresh a cart before the checkout, which places the cart as last calculated.
- **The audit log records each event once, on the instance that emits it** (`@unchainedshop/events`): it subscribed through the event transport, so a transport that delivers every instance's events logged each event once per instance and without the request's user, and EventBridge as the only transport logged nothing.
- **Gate Control shows an outdated ticket QR code as invalid before it is redeemed** (`@unchainedshop/ticketing`): `ticketLookup` returned the ticket for a QR code whose access key no longer matched, so the check showed "Valid ticket" until Redeem refused it; it now fails with `TicketAccessKeyInvalidError` like `scanTicket`.
- **An Apple Wallet pass that changes twice within a second reaches its devices** (`@unchainedshop/ticketing`): `Last-Modified` has whole seconds, so devices that fetched the first change got 304 for the second and kept the older pass.
- **The ticket sales report counts an exchanged ticket under its new date** (`@unchainedshop/ticketing`): it counted the ticket and its price under the date it was bought for.
- **A failed work item is retried for the worker it was added for** (`@unchainedshop/core`, `@unchainedshop/core-worker`): the retry dropped the `worker` given to `addWork`, so work for one device could run on any instance after a failure. Work stores that worker as `assignedWorker` and the retry is pinned to it; work added without a worker is retried on any worker, not on the one that ran it.
- **A database upgraded from 4.x runs the v5 migrations it skipped** (`@unchainedshop/platform`, `@unchainedshop/core-products`): the runner ran only migrations with an id above the newest recorded one, so a 4.9 database never ran the price-tier and order-calculation migrations and a 4.8 database never ran the price-tier one, and prices and order totals read wrong; it runs every migration without a record, and the price-tier migration leaves products that have a `minQuantity` tier.
- **`addMultipleCartProducts` adds all items or none** (`@unchainedshop/core`): an item that sold out or failed validation left the earlier items in the cart with their units reserved; it now validates and reserves every item before it adds any.
- **A used-up reimbursement code answers `OrderDiscountCodeUsageLimitExceededError`** (`@unchainedshop/ticketing`): `addCartDiscount` answered "Unexpected error", and a checkout that found the code used up or not valid failed with `detailCode: "Error"`; a code that is not valid answers `OrderDiscountCodeNotValidError`.
- **`InvalidTicketSaleRulesError` no longer repeats the entered sale rules** (`@unchainedshop/ticketing`): `updateTicketEvent` returned them in `extensions.saleRules`.
- **Order mails list the discounts** (`@unchainedshop/platform`): `getOrderSummaryData` had no discounts total, so the subtotal, delivery and payment of a discounted order did not add up to its total. `prices.discounts` and `rawPrices.discounts` now carry it, and the text mail shows a Discount line.
- **`contractConfiguration.supply` reports an unset supply as `-1`** (`@unchainedshop/api`): a ticket date without a capacity broke the Admin UI ticketing lists with "Unexpected error".
- **Cancelling a date sends each order one code and one mail** (`@unchainedshop/ticketing`): `cancelTicketPerformance` cancelled each category as its own event, so an order with tickets of two categories got two codes and two identical-looking mails; the new `services.ticketing.cancelTicketPerformance` credits all tickets of an order in one code.
- **Datatrans releases an authorization that can no longer pay its order, as Stripe does** (`@unchainedshop/plugins`): the webhook cancels it when the reserved tokens sold out, the cart total or its payment changed, or another transaction paid the order, and it completes an order that was checked out before the payment; it answered 500 or 400 and kept the authorization until it lapsed.
- **Admin UI: Copilot loads its tools only when the engine answers `/chat`** (`@unchainedshop/admin-ui`): without a `chat` configuration, the Copilot page fetched `/chat/tools`, got the Admin UI page back and logged "Error fetching tools".
- **The MCP sales tools and the Admin UI dashboard total each currency on its own** (`@unchainedshop/api`, `@unchainedshop/admin-ui`): `SALES_SUMMARY`, `MONTHLY_BREAKDOWN`, `TOP_PRODUCTS` and the dashboard added up orders in different currencies and labelled the sum with the currency of the first order; the sales tools answer the totals of each currency in `currencies`, and `TOP_PRODUCTS` one entry per product and currency.
- **Stripe keeps a payment that confirmed its order when a later checkout step fails** (`@unchainedshop/plugins`): a failing delivery adapter got the payment refunded.
- **Admin UI: an uploaded product image appears without a reload** (`@unchainedshop/admin-ui`): the upload refetched only the `Product` query, which the Media tab of a ticket production does not run.
- **`addPushSubscription` refuses a subscription without `keys.p256dh` with `PushSubscriptionInvalidError`** (`@unchainedshop/api`): it answered an internal error.
- **The cart mutations refuse an inactive product with `ProductWrongStatusError`** (`@unchainedshop/core-orders`, `@unchainedshop/api`): `addCartProduct`, `addMultipleCartProducts`, `updateCartItem` and `addCartQuotation` answered an internal error, and `checkoutCart` the `detailCode` `Error`.
- **A refused `checkoutCart` no longer repeats its `paymentContext` and `deliveryContext`** (`@unchainedshop/api`): `OrderCheckoutError` copied both into `extensions`, so payment tokens ended up in client logs and error tracking.
- **Datatrans stores the transaction id that Datatrans reports and refuses to confirm a cancelled or failed transaction** (`@unchainedshop/plugins`): a transaction id sent as `["…"]` was stored as sent, and confirming such an order answers `OrderPaymentNotCapturableError` instead of confirming it without settling.

- **The Payrexx, Saferpay and PostFinance Checkout webhooks release an authorization that can no longer pay its order, as Stripe and Datatrans do** (`@unchainedshop/plugins`): they check out through `services.orders.checkoutOrRelease`, acknowledge notifications that cannot pay an order, and PostFinance Checkout also handles the authorization of a deferred transaction (listener on Transaction) and refunds each transaction once.
- **Saferpay `cancel()` reports a cancelled authorization** (`@unchainedshop/plugins`): it compared Saferpay's id with the local one, so a rejected order's payment stayed PAID.
- **Order mails name the payment and delivery methods and date the order in the message locale** (`@unchainedshop/platform`): they showed adapter keys like `shop.unchained.invoice` and the server's date format; `getOrderSummaryData` returns the adapter labels in `payment` and `delivery`.
- **Orders without a contact e-mail address get no confirmation or rejection mail** (`@unchainedshop/platform`): an anonymous box office sale queued an e-mail without recipient, whose work failed with `RECIPIENT_REQUIRED`.
- **Admin UI: pages skip the lists and counts the user may not see** (`@unchainedshop/admin-ui`): every page loaded the languages, countries and currencies, and the dashboard the users count and the shop setup counts, so staff without the view permissions, such as gate staff, got `NoPermissionError`s; the users count is only asked for while logged out, where it decides the redirect to `/install`.
- **Admin UI: media images fall back to their file name as alt text** (`@unchainedshop/admin-ui`): images without a title or subtitle had the alt text "Error loading image", also when they loaded.
- **Admin UI: the status selectors show the stored status** (`@unchainedshop/admin-ui`): after a refused change, the product, assortment, filter and ticket production status buttons showed the refused choice until a reload.
- **The box office sells after the online sale end** (`@unchainedshop/ticketing`): `salesEnd` refused the carts of box office staff too, so the door could not sell once the online sale had closed; carts of users with `sellAtBoxOffice` are no longer bound by it.
- **The Admin UI's ticket counts and order limit say what they count** (`@unchainedshop/ticketing`): "All dates" counted seats held in carts as sold, the box office showed "Available 0" for a date with an unlimited category, and "Tickets per order (max.)" limits each category of a date on its own; the list shows `soldTickets` (`-` for viewers who may not see tickets), the box office "Unlimited" and the label "Tickets per category and order (max.)".
- **The Redis event transport connects** (`@unchainedshop/plugins`): `RedisEventEmitter` never called `connect()`, so its first subscription or event stopped the engine through `unhandledRejection`; while Redis is unreachable it now logs one warning and drops the events of that time, and it needs `@redis/client` 5 or later.
- **Gate Control shows tickets whose buyer contact gate staff may not see** (`@unchainedshop/ticketing`): looking up a ticket of a date more than 24 hours ahead, e.g. an exchanged one, answered "Not allowed", and admitting one redeemed it but showed "Not allowed"; the ticket now shows without the buyer's e-mail and phone.
- **The production page treats a date as cancelled once all its categories are** (`@unchainedshop/ticketing`): "Next:" could name a cancelled date, the Dates tab took the CANCELLED badge and the "Cancel date" button from the first category alone, and the delete dialog advised cancelling dates that were already cancelled.
- **A stopped event listener worker starts no more work** (`@unchainedshop/core`): a work event after `stop()` started a batch 300 ms later, which failed on the closed database during `shutdown()` with `MongoNotConnectedError`.
- **Reimbursement codes are priced in the country and currency of the order** (`@unchainedshop/ticketing`): `cancelTicket`, `cancelEvent` and `cancelTicketPerformance` priced them in the country and currency of the admin who cancelled, so a EUR order cancelled by an admin working in CHF got a CHF code it could not redeem.

### Improvements
- **Stripe capture, cancel and refund requests carry an idempotency key per payment intent** (`@unchainedshop/plugins`), so a webhook release and a rejection at the same time refund once.
- **`services.orders.checkoutOrRelease(orderPayment, { transactionId, paymentContext, paysOrder })` checks out an order with the transaction a payment webhook reports, or cancels the transaction through its adapter when it can no longer pay the order** (`@unchainedshop/core`): the Stripe and Datatrans webhooks share the rule through it.
- **The ticketing admin plugin lists the tickets of an order on its page** (`@unchainedshop/ticketing`): number, event date and category, attendee and status, with a link to each ticket.
- **`getTicketsText` lists the tickets of an order for the order confirmation** (`@unchainedshop/ticketing`): the quantity, event, category, date, location and attendees of each ticket position and the tickets PDF link; `examples/ticketing` and the guide append it to `ORDER_CONFIRMATION`.
- **`Token.exchangedTo` names the ticket an exchanged ticket was replaced by** (`@unchainedshop/ticketing`): Gate Control shows an exchanged ticket as "Ticket exchanged" with the new date instead of "Ticket cancelled", and the `TICKET_CANCELLED` mail names the category and the attendee of the ticket.
- **Reimbursement codes are 46 to 48 characters instead of 110** (`@unchainedshop/ticketing`): capitals and digits without look-alike letters in groups of six, like `T07M6J-2605ME-GQJFFJ-40MH3E-8AWPKG-99SNVQ-E4M1`, with a 96-bit signature; codes issued before keep working.
- **The sales report shows cancellations and payment method names** (`@unchainedshop/ticketing`): performances get `cancelledTickets` and `eventCancelled`, orders `paymentProviderLabel` and payment providers `label` (the adapter label, else its key); the Admin UI shows them and the CSV files get the columns `eventCancelled`, `cancelledTickets` and `label`.
- **Both Redis adapters read `REDIS_URL` and `REDIS_PREFIX`** (`@unchainedshop/plugins`, `@unchainedshop/cache`): `REDIS_URL` carries a password, TLS (`rediss://`) and the database (`redis://redis:6379/2`) and takes the place of `REDIS_HOST`, `REDIS_PORT` and `REDIS_DB`, which still apply without it; `REDIS_PREFIX` defaults to `unchained:`.
- **Admin UI: the work queue lists message work again, a "Hide messages" switch leaves it out** (`@unchainedshop/admin-ui`): the All Workers tab hid `MESSAGE`, `EMAIL`, `SMS` and `PUSH` work, so the failed mails the work queue warning counts were missing from the list it links to.

## v5.0.0-alpha.15 (2026-12-01)

### Security
- **Checkout charges only stored payment credentials of the order owner** (`@unchainedshop/core`): a `paymentCredentials` object in the payment context selects them by token instead of reaching the adapter as sent.
- **Stripe pays an order with a mere authorization only under `captureMethod: manual`, and an expired authorization blocks the confirmation** (`@unchainedshop/plugins`).
- **Stripe drops the Connect settlement fields of the shopper's transaction context and registers setup intents only for the user who signed them** (`@unchainedshop/plugins`), see MIGRATION.md.
- **Datatrans registers an alias only for the user who started the transaction and no longer logs the expected webhook signature** (`@unchainedshop/plugins`), which was the sign key in static-sign mode.
- **The Payrexx webhook only checks out the current payment of an order, and a rejected Payrexx checkout no longer cancels the reservation of the gateway it was given** (`@unchainedshop/plugins`).
- **Checkout rechecks that the selected delivery and payment providers are still supported** (`@unchainedshop/core`).
- **Box office clerks with an organizer scope take counter payments only for carts within their scope** (`@unchainedshop/ticketing`); `createBoxOfficeSaleRule(canAccessEvent)` grants `sellAtBoxOffice` the same way in project roles.
- **Removing an e-mail address revokes its verification and reset tokens, and a WebAuthn challenge logs in once** (`@unchainedshop/core-users`).
- **Revoking an admin's sessions also ends the impersonation tokens the admin issued** (`@unchainedshop/api`).
- **`shopInfo.adminUiConfig.userTags` adds the stored user tags only for callers with `viewUsers`** (`@unchainedshop/api`).
- **Bulk import payloads are private files** (`@unchainedshop/plugins`): their GridFS URLs were predictable and unsigned.
- **CSV exports put a `'` before cells that start like a formula and remove their file when the download URL fails** (`@unchainedshop/core`): MinIO had left private exports in the public bucket.
- **MCP tools no longer log their parameters, which included passwords and provider configuration** (`@unchainedshop/api`); order and user lookups omit provider configuration and credential tokens, and `ADD_MEDIA` refuses failed downloads.
- **ERC metadata no longer signs private product media** (`@unchainedshop/plugins`).
- **Admin UI: order items render the product title as text, Matomo no longer receives `token` query parameters, and `/external` frames only configured extension links** (`@unchainedshop/admin-ui`).
- The kitchensink, kitchensink-express and ticketing examples no longer create and log an admin access token when `NODE_ENV` is `production`.

### Breaking
- **Order and account mails are queued by the core services instead of event subscribers** (`@unchainedshop/core`, `@unchainedshop/core-users`, `@unchainedshop/platform`), see MIGRATION.md.
- **`memoizeWithTTL` is removed** (`@unchainedshop/utils`): use `cached()` from `@unchainedshop/cache`, see MIGRATION.md.
- **`resolveDefaultContext` is removed** (`@unchainedshop/api`): use `getLocaleContext`, see MIGRATION.md.
- **`context.loaders` drops the unused `assortmentLinkLoader`, `productBySKULoader`, `productVariationLoader` and `warehousingProviderLoader`** (`@unchainedshop/api`): load through the modules instead.
- **The product ids of filters and assortments live in the cache adapter** (`@unchainedshop/core-filters`, `@unchainedshop/core-assortments`): `filtersSettings.productIds` and `assortmentsSettings.productIds` replace the `*CachedProductIds` options, and more than one instance needs Redis, see MIGRATION.md.
- **`@unchainedshop/events`, `@unchainedshop/core` and `@unchainedshop/cache` are peer dependencies of the engine packages**, so a mismatching version fails the install instead of loading a second copy; `@unchainedshop/platform` still installs them, see MIGRATION.md.
- **`forceLiveCollection` and `UNCHAINED_FILTER_CACHE_TTL_MS` are removed** (`@unchainedshop/core`, `@unchainedshop/core-filters`, `@unchainedshop/core-assortments`): `services.filters.searchProducts` takes an `assortmentId` instead, see MIGRATION.md.
- **`workQueueOptions.skipInvalidationOnStartup` is `skipCacheWarmingOnStartup`** (`@unchainedshop/platform`): startup only builds missing entries now, see MIGRATION.md.
- **`services.filters.loadFilters` returns facets with count accessors** (`@unchainedshop/core`): `loadFilterOptions` takes `productIdSets` and `FilterDirector.filterFacets` is removed, see MIGRATION.md.
- **Currency decimals are checked and fixed** (`@unchainedshop/core-currencies`, `@unchainedshop/api`): a new currency gets its ISO 4217 minor unit unless `decimals` (0 to 18) is given, which other codes like BTC must do, and updates can't change it, see MIGRATION.md.
- **`Currency.decimals` is the precision amounts are stored with, at most 9** (`@unchainedshop/api`), also in MCP.
- **`getDecimals` is `currencyDecimals` in `@unchainedshop/utils`** (`@unchainedshop/core-products`).
- **PostFinance Checkout `orderIsPaid(total, transaction)` takes `{ currencyCode, amount, decimals }` and answers synchronously, and `transactionIsPaid` is removed** (`@unchainedshop/plugins`), see MIGRATION.md.
- **The ticketing `buildSalesReportCsv(report, decimals)` and `toDecimalAmount(amount, decimals)` replace `currencyDigits`** (`@unchainedshop/ticketing`), see MIGRATION.md.
- **Carts reserve tokenized products** (`@unchainedshop/core`, `@unchainedshop/core-warehousing`) for `options.warehousing.reservationExpiresInMinutes` (10), signing the payment extends them to `paymentReservationExpiresInMinutes` (30), and confirmation sells or rejection releases them; sold-out products answer `ProductSoldOutError` instead of `TicketSoldOutError`, see MIGRATION.md.
- **Supply locks and token counting in adapters are removed** (`@unchainedshop/core`, `@unchainedshop/core-orders`, `@unchainedshop/plugins`, `@unchainedshop/ticketing`): `modules.orders.lockSupply`, `modules.warehousing.tokensQuantity`, `passes.countReservedTickets`, `passes.countAvailableTickets`, `TicketProductionLockedError` and the virtual warehousing `stock`; use `modules.warehousing.countReservedTokens` and `countAvailableTokens`.
- **Only the first supported virtual warehousing provider tokenizes a product, not every active one** (`@unchainedshop/core`), see MIGRATION.md.
- **Ticket productions have actions of their own** (`@unchainedshop/ticketing`): `viewTicketProductions`, `updateTicketPerformance`, `publishTicketProduction` and `unpublishTicketProduction` instead of `manageProducts`, see MIGRATION.md.
- **The organizer scope applies through the roles** (`@unchainedshop/ticketing`): the ticketing mutations no longer check `canAccessEvent`; grant their actions with `inTicketEventScope` instead of `() => true`, see MIGRATION.md.
- **Ticket sale times are `TicketSaleTime`** (`@unchainedshop/ticketing`): `TicketSaleRules.salesStart` and `salesEnd` and their inputs take `{ at }` or `{ minutesBeforeStart }` (`@oneOf`) instead of `DateTime`, see MIGRATION.md.

### Improvements
- **One cache layer** (`@unchainedshop/cache`): expiring caches stay in the memory of each instance, and derived data lives in the cache adapter, in memory or in Redis with `setCacheAdapter(createRedisCache())`, which drops changed values on all instances at once.
- **Product changes reach filtered search** (`@unchainedshop/plugins`): the `INVALIDATE_PRODUCT_ID_CACHES` worker of the base preset rebuilds changed filters and assortments every 10 minutes.
- **Facet counting takes less than half the CPU** (`@unchainedshop/core`).
- **API loaders only batch** (`@unchainedshop/api`, `@unchainedshop/ticketing`): DataLoaders pass `{ cache: false }`, and a deleted ticket production no longer resolves for its performances.
- **New carts pick their currency from the cached currency list** (`@unchainedshop/core`).
- **`options.warehousing.filterSupportedProviders` routes products to warehousing providers** (`@unchainedshop/core-warehousing`, `@unchainedshop/core`), like the delivery and payment options; tokens keep the provider that issued them (`warehousingProviderId`).
- **Warehousing adapters protect and hold their tokenized products through `protection` and `holds` delegates** (`@unchainedshop/core`, `@unchainedshop/core-warehousing`); an external owner returns a supply snapshot with `registerVirtualWarehousing({ supply })`.
- **Protected seats** (`@unchainedshop/core-warehousing`): `options.warehousing.getProtectedQuantity({ productId, orderId })` withholds units from the reservations of other orders and from exchanges, e.g. for a waitlist.
- **`Order.reservedUntil`** (`@unchainedshop/api`): when the first token reservation of a cart expires, for a countdown in the storefront.
- **Stripe captures on confirmation with `captureMethod: manual`** (`@unchainedshop/plugins`): it authorizes at checkout, and a checkout whose reserved tokens sold out meanwhile cancels the authorization or refunds the payment.
- **Ticket sales open and close relative to each date** (`@unchainedshop/ticketing`): minutes before the start (negative: after it), resolved by `TicketEvent.salesStartsAt` and `salesEndsAt` and editable in the Admin UI.
- **Gate Control pages its roster** (`@unchainedshop/ticketing`) with `ticketAttendees(productIds, queryString, limit, offset)` and `TicketEvent.admissions` instead of reloading every ticket every 15 seconds; the `gateControl` rule checks every event a query names.
- **Performances assigned to several catalog products use their ticket production** (`@unchainedshop/ticketing`), the configurable product tagged `ticket-production`, for event details, category labels, date edits and sale rules.
- **Ticket category titles and production categories load in batches** (`@unchainedshop/ticketing`); a category without a text in the requested or system language shows its value.
- **`unchained download-llm-docs` creates `AGENTS.md`** (`@unchainedshop/platform`) when a project has neither `CLAUDE.md` nor `AGENTS.md`.

### Fixed
- **Stripe could not charge about 2% of carts** (`@unchainedshop/plugins`): payment intents no longer set a statement descriptor suffix, which Stripe refused when it was all digits.
- **Stripe confirms orders whose payment succeeded after checkout** (`@unchainedshop/plugins`): they stayed `PENDING` with an open payment.
- **Stripe stores the payment intent id as `transactionId`** (`@unchainedshop/plugins`) and no longer logs whole payment intents, client secret included, or webhook events.
- **Stripe refunds or cancels a payment that can no longer pay its order** (`@unchainedshop/plugins`), e.g. after the cart total or payment provider changed or another payment paid the order.
- **Stripe signs without a transaction context, marks an expired authorization of a rejected order refunded and logs what a webhook did to the order** (`@unchainedshop/plugins`).
- **Payment webhooks answer `400` instead of `500` or `503` for a payment that is no longer the current one of its order** (`@unchainedshop/plugins`).
- **Payment adapters charge in the units of the payment provider** (`@unchainedshop/plugins`): Stripe, Datatrans, Saferpay, Payrexx and PostFinance Checkout convert from the decimals of the currency, and Cryptopay only counts a wallet whose decimals match its currency.
- **A payment that can no longer be captured fails the confirmation with `OrderPaymentNotCapturableError`** (`@unchainedshop/core`, `@unchainedshop/api`) instead of "Unexpected error."; payment adapters throw it with `cause: PaymentError.NOT_CAPTURABLE`.
- **Service errors reach clients the same way everywhere** (`@unchainedshop/core`, `@unchainedshop/api`, `@unchainedshop/plugins`), e.g. `OrderPaymentChangedError` at checkout, without the messages of programming or database errors.
- **Emails show amounts with the decimals of their currency** (`@unchainedshop/platform`, `@unchainedshop/ticketing`, `@unchainedshop/utils`): order emails divided by 100; `ch.priceToString` takes `decimals` and `formatAmount` formats an amount in its currency.
- **The Admin UI shows and edits amounts with the decimals of their currency** (`@unchainedshop/admin-ui`, `@unchainedshop/ticketing`): its price editors know all currencies, and the SDK exports `useFormatPrice`.
- **Admin UI: rejected orders show their rejection date, and the token tab shows refused changes** (`@unchainedshop/admin-ui`).
- **Order lists honor projections, sorting and pagination** (`@unchainedshop/core-orders`, `@unchainedshop/api`), also in MCP, newest first by default.
- **Users created without a password or passkey get the enrollment link instead of the verification link** (`@unchainedshop/core`, `@unchainedshop/api`), see MIGRATION.md for identity provider logins.
- **`services.users.createUser` requires a username or an email** (`@unchainedshop/core`, `@unchainedshop/api`), also for the MCP `CREATE` and `ENROLL` user actions.
- **The MCP `ENROLL` user action keeps the profile under `profile` and marks the password as initial** (`@unchainedshop/api`).
- **Account mails are in the language of the user** (`@unchainedshop/platform`).
- **The audit log no longer records requested verification and enrollment mails as done** (`@unchainedshop/events`), and the user of an event no longer takes the name of the requester, which account changes carry as `actor`.
- **CSV exports write ISO 8601 dates and every column their import reads** (`@unchainedshop/core`), and re-imported tags no longer merge into one.
- **The filter CSV export is no longer empty and keeps the texts of each filter** (`@unchainedshop/core`).
- **Bulk import keeps the options of a filter when an event omits them** (`@unchainedshop/core`, `@unchainedshop/admin-ui`).
- **The Admin UI CSV imports drop the `'` that exports put before cells that start like a formula** (`@unchainedshop/admin-ui`).
- **Product writes store drafts as `null`** (`@unchainedshop/core-products`), also through bulk import, and a migration converts existing `DRAFT` strings; bundle and proxy lookups keep the caller's `productSelector.$or`.
- **`firstActiveProductProxy` and `firstActiveProductBundle` skip deleted products** (`@unchainedshop/core-products`).
- **`modules.assortments.findProductIds` returns a copy** (`@unchainedshop/core-assortments`): a filter adapter that sorted it in place reordered the cached assortment for every search.
- **A `filterQuery` key named like an object property, e.g. `constructor`, no longer breaks the search** (`@unchainedshop/core`).
- **Exchange rate lookups no longer create indexes on every call** (`@unchainedshop/core-products`).
- **Slugs keep accented letters as their base letter** (`@unchainedshop/utils`): "Café" gets `cafe` instead of `caf`; existing slugs stay.
- **MinIO removes the uploaded object when `MINIO_UPLOAD_PREFIX` is set** (`@unchainedshop/plugins`).
- **`registerVirtualWarehousing` providers are active for tokenized products only** (`@unchainedshop/core`): other products listed them with stock 0 in `simulatedStocks`.
- **ETH Minter serials come from one counter per contract** (`@unchainedshop/core-warehousing`, `@unchainedshop/plugins`), so products that share a contract no longer mint the same serials.
- **Ticket exchanges find the ticket production of both dates and keep a retry on its date** (`@unchainedshop/ticketing`).
- **Ticket event and production lists page stably** (`@unchainedshop/ticketing`), with `_id` breaking ties.
- **Rescheduling a performance shows the issued ticket count only to staff who can see all categories** (`@unchainedshop/ticketing`); others confirm without a count.

## v5.0.0-alpha.14 (2026-11-19)

### Security
- **Token access keys require `UNCHAINED_SECRET`** (`@unchainedshop/core-warehousing`, `@unchainedshop/api`): without it the key was a hash of the token id and its owner alone, so anyone who knew both could forge an `x-token-accesskey`. `buildAccessKeyFromToken` now throws, so `Token.accessKey` and requests carrying the header fail until the variable is set.

### Breaking
- **`services.ticketing.removeTicketProductionMediaCopies` is removed** (`@unchainedshop/ticketing`): a removed production media now syncs the performances of its own production instead of scanning every production.
- **The ticketing remove services remove the products** (`@unchainedshop/ticketing`): `removeTicketPerformance`, `removeTicketCategory` and `removeTicketProduction` take `{ services }` as their last argument and call `services.products.removeProduct` themselves, so callers no longer remove the returned ids.
- **Cancellation credits and mails follow the purchase** (`@unchainedshop/ticketing`): `cancelEvent` and `cancelTicket` issue one credit and one message per order, mailed to the order contact, instead of one per ticket owner, so walk-ins served by one box-office operator each get theirs. The `EVENT_CANCELLED` and `TICKET_CANCELLED` template input gains `orderId`, and `userId` is missing for tickets exported to a wallet.

### Improvements
- **Login with a code in the Admin UI** (`@unchainedshop/admin-ui`, `@unchainedshop/api`): while the users option `loginCode` is enabled, the login offers "Log in with a code" and `/login-code` takes the code or the link of the mail. The new `AdminUiConfig.loginCodeEnabled` tells the Admin UI.
- **Order actions in the Admin UI report their errors** (`@unchainedshop/admin-ui`): confirm, reject, pay and deliver failed silently; they show the error now, and for `OrderLockedError` that another process is working on the order.
- **Enrollments in the Admin UI** (`@unchainedshop/admin-ui`): suspend until a date, terminate with a reason and a comment, and set or remove the end date; the detail shows the contract start, the end date and the cancellation.
- **Quotation proposals with price and quantity** (`@unchainedshop/admin-ui`): the proposal form sets the price of the quote, net or gross and taxable or not, and its quantity.
- **Product type filter** (`@unchainedshop/admin-ui`): the product list filters by product type.
- **Tag filter in the ticketing admin plugin** (`@unchainedshop/ticketing`, `@unchainedshop/admin-ui`): productions and events filter by tags; `@unchainedshop/admin-ui/ui` exports `SearchWithTags` for plugins.
- **"Update all dates" in the ticketing admin plugin** (`@unchainedshop/ticketing`): the production header runs `syncTicketProduction`, e.g. after an import.
- **`modules.warehousing.tokensQuantity(selector)`** (`@unchainedshop/core-warehousing`): sums the quantities of the matching tokens, beside the document count `tokensCount`. The ETH minter uses it instead of loading every token of the product on each stock estimate.
- **`TicketEvent.available`** (`@unchainedshop/ticketing`): the tickets that can still be bought, counted like checkout (issued tickets and PENDING orders), `null` without a capacity and `0` when sold out or cancelled (`passes.countAvailableTickets`). The admin plugin's event list and Box Office use it, so the Box Office also sells events without a capacity, whose issuer stock is 0.
- **Exchanging tickets between dates** (`@unchainedshop/ticketing`): `exchangeTickets(tokenIds, productId)` (action `cancelTicket`, organizer scope on both dates) moves tickets to another date of their production, all or none and safe to retry. Each ticket is cancelled and replaced with the same order position, owner and metadata, and `TICKET_EXCHANGED` is emitted; cancelling and rebooking work as before.
- **Stripe API version `2026-11-18.endive`** (`@unchainedshop/plugins`): the plugin follows the current `stripe` 23 release.

### Fixed
- **The roles guard privileged users** (`@unchainedshop/api`): `userHasPermission` refuses the user actions on a privileged user without `managePrivilegedUsers`, so `User.viewerAllowedActions` no longer offers them to the Admin UI and custom resolvers checking these actions are guarded too.
- **Order and enrollment details load without the provider `manage*` actions** (`@unchainedshop/admin-ui`): they asked for the provider `configuration` that alpha.12 restricted.
- **Saving the token tab keeps `ercMetadataProperties`** (`@unchainedshop/admin-ui`): the form removed them; it edits them now, and the contract address is optional.
- **Retrying a work refuses masked input** (`@unchainedshop/admin-ui`): the retry form sent the `******` of obfuscated fields back as input.
- **Missing Admin UI texts** (`@unchainedshop/admin-ui`): 21 texts of the bulk actions, the enrollment detail and the last-admin error had no English or German translation.
- **Ticket prices keep their tax flags** (`@unchainedshop/ticketing`): saving a category or the price of a date in the admin plugin removed `isTaxable` and `isNetPrice`; the category form edits them now.
- **Changing the tag filter starts at the first page** (`@unchainedshop/admin-ui`): lists with a tag filter kept their page, so a filtered list could show nothing.
- **`PRODUCT_REMOVE_MEDIA` names the product** (`@unchainedshop/core-products`): it carries `{ productId, productMediaId }`, only for media that existed; removing several media at once emitted `{ assortmentMediaId }`, so ticketing kept their copies on the performances.
- **A ticket's price follows its own order position** (`@unchainedshop/ticketing`): `findTicketPrice` and `getTicketDetails` took the first position of the order with the same event, so with two lines of one event the second ticket showed the first line's price. The new `findTicketPurchase` returns a ticket's order and position.
- **Capacity changes and removals of ticket dates wait for running checkouts** (`@unchainedshop/ticketing`, `@unchainedshop/core-orders`): they hold the products' supply locks (new `modules.orders.lockSupply`), so a capacity lowered while a checkout sells the last seat no longer ends below the issued tickets; a busy lock answers `TicketProductionLockedError`.
- **The gate's refusal reason agrees with the ticket issuer** (`@unchainedshop/ticketing`): `scanTicket` read an invalid entry window as unbounded while the issuer refused everyone. Both use the new `explainEntryRefusal`, and `TicketStatus`, `getTicketStatus` and `TicketNotRedeemableReason` moved out of the resolvers (same package exports).
- **Gate Control and the Box Office keep productions apart** (`@unchainedshop/ticketing`): they grouped the categories of a performance by title, start and location, so two productions with the same values merged. The new `TicketEvent.productionId` groups the dates of a production; standalone events still group by those values.
- **The ticketing admin plugin edits prices in every country and currency** (`@unchainedshop/ticketing`, `@unchainedshop/admin-ui`): categories edit their price list with the product commerce rows, and dates and events get a Prices tab with the product commerce form. The forms took one price in the shop currency, which replaced every other price. `@unchainedshop/admin-ui/modules/product` exports `CommerceForm`, `PricingFields`, `toPricingFormValues` and `toPricingInput`; `TicketPriceInput` takes `minQuantity`.
- **The Commerce tab saves prices in more than one country or currency** (`@unchainedshop/admin-ui`): it wanted one price without a min quantity among all rows, so a product with a CHF and a EUR price could not be saved. The rule now holds per country and currency, as the engine picks the tiers.
- **The ticketing admin plugin forms say why a save failed** (`@unchainedshop/ticketing`): they dropped server errors such as an existing category code.

## v5.0.0-alpha.13 (2026-11-11, not published to npm)

### Improvements
- **`TOKEN_CREATED` event** (`@unchainedshop/core-warehousing`): `createTokens` emits `{ token }` for each token once the tokens are stored, after `ORDER_CONFIRMED`.
- **Order anonymization** (`@unchainedshop/core-orders`): `modules.orders.anonymize(orderId, { contextKeys?, clearContext? })` removes the contact, the billing address and context keys of an order in any status and emits `ORDER_ANONYMIZED` with `{ orderId }` only; `modules.orders.positions.anonymize` removes position configurations, and `updateContact(…, { eventPayload: 'ids' })` emits `ORDER_UPDATE` without the contact.
- **Session length per login** (`@unchainedshop/api`): `context.login(user, { expiresIn })` signs the JWT and sets the cookie for `expiresIn` seconds (`signAccessToken` takes the same option), so a custom login can last longer or shorter than `UNCHAINED_TOKEN_EXPIRY_SECONDS`, which the built-in login mutations keep using.
- **Passwordless login with a link and a code** (`@unchainedshop/core-users`, `@unchainedshop/core`, `@unchainedshop/api`, `@unchainedshop/plugins`, `@unchainedshop/platform`): opt-in with the users option `loginCode`. `requestLoginCode(email)` queues a `LOGIN_CODE` work that mails a link and a numeric code (`ACCOUNT_ACTION` `login-code`), and `loginWithLoginCode(email, code | token)` logs in once. Challenges are HMAC-hashed, expire, count attempts and are throttled per address. The worker calls `services.users.sendLoginCode`, which only sends codes to verified addresses or to accounts without a password or passkey. See Login Codes in the docs.

### Fixed
- **Order mutations answer `OrderLockedError` while another process holds the order** (`@unchainedshop/api`): `confirmOrder`, `rejectOrder`, `payOrder`, `deliverOrder` and their MCP tools answered a generic error after the 2 second lock wait.
- **`payOrder`, `deliverOrder` and the Cryptopay webhook confirm an order once** (`@unchainedshop/core`): `services.orders.processOrder` reads the order again under the lock of `confirmOrder` and `rejectOrder`, so racing calls no longer send the delivery and create the tokens twice. The mutations and their MCP tools go through the new `services.orders.payOrder` and `services.orders.deliverOrder`, which mark the payment or delivery only once they hold the lock, so a call that answers `OrderLockedError` changes nothing and can be retried.
- **Concurrent checkouts no longer sell more than the supply of a tokenized product** (`@unchainedshop/core`): checkouts validate the positions, and confirmations of pending orders run, under a lock on each tokenized product with a `tokenization.supply`, held until the order and its tokens are saved. A checkout that waits more than 2 seconds for it answers `OrderLockedError`.

## v5.0.0-alpha.12 (2026-11-11)

### Security

- **Breaking: Node.js 26.12.1 is the minimum** (`@unchainedshop/platform`): the engines floor moves to the patched release of Node 26.
- **The Payrexx webhook acts only on Payrexx order payments** (`@unchainedshop/plugins`): it checked out whatever order payment `transaction.referenceId` named, without authentication, including one of another payment provider, and a non-string `referenceId` reached the id filter as a MongoDB operator. Such requests now get `400`. ([GHSA-2qrc-w7mc-j6cr](https://github.com/unchainedshop/unchained/security/advisories/GHSA-2qrc-w7mc-j6cr))
- **Signed GridFS upload URLs expire and cannot be replayed, and uploads are no longer served inline** (`@unchainedshop/plugins`): a used or expired `putURL` stayed a write capability on its file. Downloads carry `nosniff` and a sandbox CSP, and only known-safe image, audio and video types are served inline. ([GHSA-4m6j-2f8h-6p9c](https://github.com/unchainedshop/unchained/security/advisories/GHSA-4m6j-2f8h-6p9c))
- **Token ownership requires a subject** (`@unchainedshop/api`): exporting a token to a wallet removes its `userId`, so anonymous callers could read and invalidate every exported token. ([GHSA-5rrj-3q6r-796m](https://github.com/unchainedshop/unchained/security/advisories/GHSA-5rrj-3q6r-796m))
- **`verifyEmail` no longer hands a foreign session to the token owner** (`@unchainedshop/api`): a signed-in user who opened someone else's verification link had their cart moved to that account and was logged in as it. Guest sessions keep being migrated. ([GHSA-6cfp-2g2j-6jv3](https://github.com/unchainedshop/unchained/security/advisories/GHSA-6cfp-2g2j-6jv3))
- **Breaking: tighter cross-site defaults** (`@unchainedshop/api`, `@unchainedshop/plugins`): `/graphql` no longer sends `Access-Control-Allow-Credentials` to a reflected origin and answers `415` for form-urlencoded, multipart and `text/plain` bodies, and `/bulk-import` and `/temp-upload` refuse `Sec-Fetch-Site: cross-site` with `403`. Pass `cors` to `startPlatform` to allow a storefront origin. See `MIGRATION.md`. ([GHSA-774c-x9hf-j87f](https://github.com/unchainedshop/unchained/security/advisories/GHSA-774c-x9hf-j87f))
- **Payment adapters only accept a payment that belongs to the order** (`@unchainedshop/plugins`): Cryptopay settled a fiat order for an underpaid or unpriced crypto transfer, Datatrans and Saferpay accepted a transaction issued for another order payment (Datatrans transactions must carry the payment's `refno`), and Apple IAP trusted receipt info sent with the checkout. The Apple IAP webhook compares its shared secret in constant time and refuses non-string transaction ids. ([GHSA-6rxv-f6h5-vhp7](https://github.com/unchainedshop/unchained/security/advisories/GHSA-6rxv-f6h5-vhp7))
- **Push subscriptions need a string key** (`@unchainedshop/core-users`): a query operator as `keys.p256dh` decided whose subscriptions `unsubscribeFromOtherUsers` removed. It is refused with cause `PUSH_SUBSCRIPTION_INVALID`.

- **Only privileged users change privileged users** (`@unchainedshop/api`): a role with `manageUsers` could give itself or anybody the admin role or take it away, and a role that may update users could set an admin's password, change their e-mail or username, remove, log out or impersonate them, also through the bulk user mutations. Doing so, or giving a user roles that make them privileged, now requires the new `managePrivilegedUsers` action (admin only by default). See `MIGRATION.md`. ([GHSA-pprf-rq6p-4h6h](https://github.com/unchainedshop/unchained/security/advisories/GHSA-pprf-rq6p-4h6h))
- **Breaking: `setPassword` refuses the caller's own account** (`@unchainedshop/api`): use `changePassword` or the password reset flow. A new password now ends the other sessions (`tokenVersion` is incremented) and `changePassword` hands the caller a fresh token.
- **Breaking: writing `User.meta` needs the new `updateUserMeta` action** (`@unchainedshop/api`), which only the admin role has by default.
- **Breaking: provider `configuration` needs the matching `manage*` action** (`@unchainedshop/api`): stored provider credentials were readable through `simulatedDispatches` and a cart's supported providers.
- **`confirmMediaUpload` only accepts the caller's own upload tickets** (`@unchainedshop/api`), and the reset and verification token resolvers no longer log the raw token.
- **Sensitive work fields are obfuscated by default** (`@unchainedshop/utils`, `@unchainedshop/core-worker`): the default list of `buildObfuscatedFieldsFilter` was unreachable and the filter modified the work it masked. See `MIGRATION.md`.

### Breaking

- **One-time re-login for v5 alpha users:** tokens are now signed and checked with a default `tokenVersion` of `0` instead of `1`. Tokens issued by earlier alphas to users without a stored `tokenVersion` stop working once after the upgrade; those users log in again.
- **Directors read adapters from the plugin registry only:** the `BaseDirector` factory is removed from `@unchainedshop/utils`; since v5 its adapter map was never filled and every director replaced its lookups (`IBaseDirector` remains). `BasePricingDirector` and `BaseDiscountDirector` take the adapter type symbol instead of a director name. `getAllAdapters()` now returns the adapters of all non-skipped plugins from `pluginRegistry` (new `pluginRegistry.getAllAdapters()`).
- **Plugin entry points export plugins, not adapters:** the ~55 remaining raw adapter re-exports (e.g. `Invoice`, `Stripe`, `GridFSAdapter`) are removed, as the v5 notes below already state. Use the `*Plugin` export (its adapter is `XPlugin.adapters[0]`). Helper functions (`configure…Autoscheduling`, `rangeMatcher`, `connectToMinio`, `checkEmailInterceptionEnabled`, `checkBudgetSmsCredentials`, `configureExportToken`, the Postfinance utils) and module types stay exported.
- **Plugin keys follow their adapter key:** four single-adapter plugins had a plugin key that differed from their adapter key and now use the adapter key: Apple IAP (`shop.unchained.apple-iap`), product catalog price (`shop.unchained.pricing.product-price`), enrollment order generator (`shop.unchained.worker-plugin.generate-enrollment-orders`) and export token (`shop.unchained.worker-plugin.export-token`). Adapter keys, which are stored on providers, are unchanged. Plugin keys are only used to dedupe registrations and in logs; a duplicate registration now also logs the label of the plugin that holds the key.
- **Package cleanup:** dropped the unused `multer` / `@fastify/multipart` peers of `@unchainedshop/api` (and from the examples) and the unused `express` / `fastify` peers of `@unchainedshop/plugins`. Removed the v4-style `{ name: { configure } }` default exports from the plugin `module.ts` files and the empty legacy default export of `presets/crypto`. The Swiss/EU/UK/US tax helpers are importable via `@unchainedshop/plugins/pricing/tax/<file>`.
- **graphql-yoga 6** (`@unchainedshop/api`): the `graphql-yoga` peer is now `^6.0.1`, and the graphql-js engine swap and the direct `@envelop/core` dependency are gone because yoga's own executor applies argument defaults again. See `MIGRATION.md`.
- **Examples declare what they import:** the examples import `@unchainedshop/api` via its public entry points (`@unchainedshop/api/fastify`, types from `@unchainedshop/api`) instead of `@unchainedshop/api/lib/**`, declare every `@unchainedshop/*` package they import, and no longer list the pre-JWT session packages (`@fastify/session`, `express-session`, `passport`).
- **Strict equal filter key:** the filter plugin's key had a typo (`shop.unchained.filters.strict-qual`) and is now `shop.unchained.filters.strict-equal`; the export is renamed from `StrictQualFilterPlugin` to `StrictEqualFilterPlugin`. Filter adapter keys are not stored, so no data changes.
- **ECB rates come from Frankfurter:** the `UPDATE_ECB_RATES` worker fetches the ECB reference rates as JSON from the [Frankfurter API](https://frankfurter.dev) instead of parsing the ECB XML feed, so the optional `xml-js` peer of `@unchainedshop/plugins` is dropped (also from the kitchensink examples). Deployments that restrict outbound traffic need to allow `api.frankfurter.dev` instead of `www.ecb.europa.eu`. Registering the plugin now always schedules the daily run (before, it was skipped without `xml-js`); the run makes no request when no `EUR` currency exists, and a failed run names the cause in its error message.
- **ETH minter is web3-only:** the ticket rules briefly added to the ETH minter (entry window around `ercMetadataProperties.slot`, cancelled tokens not counting against the supply, `meta.orderId`) moved to the ticket issuer of `@unchainedshop/ticketing`. Against alpha.7, `token.meta` is no longer part of the minter's ERC metadata, and `localization.uri` points to the token serial and honours `ERC_METADATA_API_PATH`.
- **Ticketing is a plugin:** `createTicketingPlugin(options)` (register it with `pluginRegistry`) and `withTicketing(platformOptions)` (for `startPlatform`) replace `setupTicketing` (the default export), `setupPDFTickets`, `setupMobileTickets` and the `@unchainedshop/ticketing/lib/express.js` / `lib/fastify.js` connectors. `connect()` mounts the ticketing routes with the other plugin routes, before the Admin UI. The plugin's module refuses to start without `UNCHAINED_SECRET` (cause `TICKETING_SECRET_MISSING`) and route paths are read when `createTicketingPlugin()` is called. The `express` / `fastify` peers are dropped; `@unchainedshop/admin-ui` is an optional peer.
- **No `@parse/node-apn`:** `@unchainedshop/ticketing` pushes Apple pass updates to APNs itself (`node:http2`, `fetch` on Deno), dropping the optional peer and its vulnerable `node-forge`; device registrations whose push token APNs reports as invalid are removed.
- **Google Wallet route redirects:** `GET /rest/google-wallet/download/:tokenId` answers `302` to the save link again instead of JSON `{ passLink }`. The renderer returns the link as a string or as `{ asURL }`; `null` answers `404`. Routes answer `404` with `{ error: '… not configured' }` for renderers that are not registered.
- **Cancellation order:** the ticketing cancel services set `meta.cancelled` (and the new `meta.cancelledDate`) before they invalidate a ticket, so `TOKEN_INVALIDATED` listeners see the cancellation. A ticket redeemed earlier keeps its redemption date.
- **Ticket counts:** `passes.getTicketsCreated` is removed; use `countIssuedTickets(productId, { skipCancelled })`, which sums token quantities and treats `meta.cancelled: false` as not cancelled. `invalidateAppleWalletPasses(unchainedAPI, token?)` only re-renders the given ticket's pass.
- **Tokenization input:** `UpdateProductTokenizationInput.contractAddress` and `tokenId` are optional. `updateProductTokenization` (and the MCP product tool) replace the tokenization as a whole, like `commerce`, `warehousing`, `supply` and `plan`; against alpha.8 and alpha.9, omitted fields are no longer kept. `ContractConfiguration.tokenId` is nullable, and `ProductTokenization.contractAddress` / `tokenId` are optional in TypeScript.
- **ERC metadata route:** tokens are looked up by product and serial for ERC-721 and ERC-1155 alike (serials match case-sensitively), unknown or non-tokenized products answer `404`, and only the EIP keys are served (`PUBLIC_ERC_METADATA_KEYS`: `name`, `description`, `image`, `properties`, `attributes`, `localization`, `external_url`, `animation_url`, `background_color`, `decimals`). ERC-721 URLs that used the product's `tokenId` instead of the token serial answer `404`.
- **Several `VIRTUAL` warehousing providers:** the first active one (oldest) alone decides `isInvalidateable` and `tokenMetadata`; a later provider can no longer turn its `false` into `true`.
- **Ticket event details live in `product.meta`:** against alpha.8 and alpha.9, the ticketing plugin reads and writes `slot`, `location`, `durationMinutes`, `doorsOpenMinutesBefore` and `category` in `product.meta` (next to `meta.cancelled`) instead of `tokenization.ercMetadataProperties`, so they are no longer part of the public ERC metadata and `updateProductTokenization` cannot wipe them. `updateTicketEvent` no longer needs a configured tokenization, sort `ticketEvents` by `meta.slot`. Every ticketing value of an event is read through `TokenizedProduct.event` (type `TicketEvent`: `startsAt`, `endsAt`, `doorsOpenAt`, `location`, `durationMinutes`, `doorsOpenMinutesBefore`, `category`, `isCanceled`, `cancelledDate`), which replaces `TokenizedProduct.isCanceled` and the `eventStartsAt`, `eventEndsAt`, `eventDoorsOpenAt`, `eventLocation` and `eventCategory` fields. Move the keys of events created with these alphas from `tokenization.ercMetadataProperties` to `meta`.
- **Built-in sale rules:** `validateTicketOrderPosition` and `createTicketOrderPositionValidator()` without `getSaleRules` now apply the sale rules stored in `meta.saleRules` of a ticket (`onSale`, `salesStart`, `salesEnd`, `maxPerOrder`), completed by those of its production; pass `getSaleRules: null` to switch them off, or your own `getSaleRules` (spread `getDefaultTicketSaleRules` to keep them). Products that already carry a `meta.saleRules` of their own may now refuse sales.
- **Enrollment lifecycle:** `EnrollmentStatus` gained `SUSPENDED`; clients with exhaustive status handling must add it. `activateEnrollment` and the new `suspendEnrollment` require the new `manageEnrollments` action (admin only by default) instead of `updateEnrollment`, as does the new `updateEnrollment(expires)`. `Enrollment.expires` is the date the enrollment ends and `null` while it renews; it no longer falls back to the end of the last period (use `periods` for that). `terminateEnrollment` of a licensed enrollment no longer terminates right away: the licensed adapter has a notice period of one billing interval, so the end is set (`expires`) to the end of the period after the current one.

- **Swiss VAT on payment fees:** `registerSwissTaxPlugins()` (and so `registerAllPlugins()`) also registers the new `PaymentSwissTaxPlugin` (`shop.unchained.pricing.payment-swiss-tax`). A payment fee charged to the buyer is part of the taxable consideration (Art. 24 para. 1 MWSTG) and follows the goods (Art. 19 para. 4): it is taxed for deliveries to CH / LI at the `swiss-tax-category` of the payment provider (DEFAULT 8.1% if not set). Swiss shops with payment fees see the tax extracted from gross fees, or added to net fees.
- **EU and UK VAT on payment fees:** `registerEuTaxPlugins()` and `registerUkTaxPlugins()` also register the new `PaymentEuTaxPlugin` (`shop.unchained.pricing.payment-eu-tax`) and `PaymentUkTaxPlugin` (`shop.unchained.pricing.payment-uk-tax`): a payment fee is an incidental expense of the supply (Art. 78(b) VAT Directive, CJEU C-276/09 Everything Everywhere; UK: SilverDoor v HMRC [2024] UKUT 147) and is taxed where the goods are delivered, at the `eu-tax-category` / `uk-tax-category` of the payment provider (the standard rate if not set).
- **Discount prices are gross:** tax adapters attribute the tax of a discount row to the `DISCOUNT` category and the discount, and the delivery and payment pricing sheets keep `baseCategory` and `discountId` of tax rows, so `OrderItemDiscount.total`, `OrderDeliveryDiscount.total`, `OrderPaymentDiscount.total`, `OrderDiscount.total` and `total(category: DISCOUNT)` are what the buyer saves (a 50% discount on CHF 200.00 incl. VAT is -100.00, before -92.51). `discountPrices()` of all pricing sheets returns the gross amount with `isTaxable` and `isNetPrice`. `applyTaxRateToTaxableRows` no longer takes a `baseCategory`.
- **Ticketing Admin UI plugin without extra slots:** `ticketingAdminPlugin()` no longer takes `additionalSlots`: their components had to be exported by the ticketing bundle, which a project cannot do. Add your own pages with a plugin of your own and `navigation: ticketingNavigation`; plugins with the same navigation label now share one submenu.
- **Attendee names by default:** without a `ticketMeta` hook, the ticket issuer now stores the attendee names of the order position configuration `attendees` (one per seat, comma-separated) as `token.meta.attendeeName`. Projects that use that configuration key for something else pass a `ticketMeta` hook.
- **Quotations in the cart:** a proposed quotation now prices its cart position: `registerBasePlugins()` registers the new `ProductQuotationPricePlugin` (`shop.unchained.pricing.product-quotation-price`, orderIndex 1), which replaces the catalog price with `quotation.price × quantity`, taxed as the proposal states (`isTaxable` / `isNetPrice`, default taxable gross). Open carts with quotation lines are repriced on their next calculation. A quotation quotes a quantity (`requestQuotation(quantity)`, `Quotation.quantity`, proposal `quantity`): `addCartQuotation` without `quantity` adds the quoted quantity (before: 1). `transformItemConfiguration` decides the total quantity of the quotation's line (`addCartQuotation` passes existing + added instead of the added quantity); the default keeps the quotation's configuration, whatever the buyer sends, and takes multiples of the quoted quantity, never less. A checked-out order reserves its quotation: while the order is pending, no other cart can add or check it out; confirming the order fulfils it, rejecting it releases it. Checkout locks the quotations and checks them again before payment. Only the owner's cart in the quotation's currency takes a quotation (`QuotationInvalidError`), checkout fails for a quotation that no longer applies instead of charging the catalog price, `addCartProduct` no longer merges into a quotation line, and a guest's open quotations move to the user on login.
- **One HTTP layer for Express, Fastify and plain Node:** `connect()` mounts the engine's endpoints (MCP, AI chat, plugin routes, back-channel logout, Admin UI) as WHATWG handlers on routes of your app, so its middleware and hooks apply. See MIGRATION.md:
  - Plugin route handlers no longer get `context.rawRequest`, they read the WHATWG `request`. Route paths are literal segments and `:name` parameters.
  - `connect()` no longer registers `cookie-parser` / `@fastify/cookie` and no longer needs `@fastify/static`. Invalid `UNCHAINED_COOKIE_*` settings stop the engine at startup.
  - `adminUIRouter` and `connectChat` are removed, `AdminUIRouterOptions` is now `AdminUIOptions`.
  - Fastify: `bodyLimit` applies to GraphQL only, MCP and chat take up to 10 MB. The Admin UI is a `GET /*` route below its prefix.
  - The AI chat only answers pages of the API's own host, `localhost` and `ROOT_URL` (more with `chat.allowedOrigins`) and requires JSON. It uses the MCP server in-process, `chat.unchainedMCPUrl` is removed.
  - `context.getHeader()` returns `string | undefined`, `GetHeaderFn` is removed.
  - Deep imports below `@unchainedshop/api/lib/` moved: the adapters, `auth` and `adminUiPlugins` to `lib/http/`, `acl` to `lib/roles/`. The entry points are unchanged.
- **Cart providers are validated:** all cart provider mutations reject a payment or delivery provider that does not exist with `PaymentProviderNotFoundError` / `DeliverProviderNotFoundError` (`updateCart` used to set it, `updateCartPayment*` / `updateCartDelivery*` answered `OrderPaymentTypeError` / `OrderDeliveryTypeError`) and one the cart does not support with `OrderPaymentTypeError` / `OrderDeliveryTypeError`.
- **`services.orders.addMultipleCartProducts({ order, items }, unchainedAPI)`** takes the cart instead of `orderId`, checks that every product exists before adding any and returns the added positions; `addCartProduct` uses it.
- **ACL events name the GraphQL field:** `ACL_DENIED` and `ACL_GRANTED_SENSITIVE` carry the schema coordinate of the checked field as `key` (`Mutation.removeUser`, `User.emails`, field-level checks included) instead of the resolver function name, and audit records add it as `unmapped.data.key`. `acl.checkAction(context, action, args, info)` takes the resolver `info` instead of `{ key }`.
- **Order locks are held until released:** `modules.orders.acquireLock` renews its lease while held, so its `ttl` (default 5 s, now also for checkout, quotations and vouchers) only bounds how long a crashed holder blocks others; release every lock you acquire. Waiters retry with jitter for up to 2 s instead of 10 × 200 ms. The unused `lockOrderDuringCheckout` orders setting is removed.

### Improvements
- **Legacy bcrypt password hashes are replaced on login** (`@unchainedshop/core-users`, `@unchainedshop/api`): a successful `loginWithPassword` against a bcrypt hash stores a PBKDF2 hash instead and removes the bcrypt one, keeping pending reset tokens and `initialPassword`, without a `USER_UPDATE_PASSWORD` event. This prepares dropping `bcryptjs` in a later major; users who never log in until then will need a password reset.
- **Push notifications without `web-push`** (`@unchainedshop/plugins`): the push notification worker encrypts (RFC 8291) and signs (VAPID) with the Web Crypto API and sends with `fetch`, so the optional `web-push` peer is gone; existing VAPID keys and subscriptions keep working. `@unchainedshop/api` no longer depends on `mime`.

- **Built-in ticket management:** `@unchainedshop/ticketing` adds a GraphQL API (`ticketEvents` / `ticketEventsCount` with `slotFrom`, `slotTo` and `tags` filters, `ticketLookup`, `scanTicket`, `updateTicketEvent`, `cancelTicket`, `cancelEvent`; `Token.ticketStatus`, `cancelledDate`, `attendeeName`, `isCanceled`; `TokenizedProduct.event` with the start, end, doors, location, duration, category and cancellation of an event; `Order.magicKey` and `ticketsPdfUrl`), the `scanTicket`, `gateControl` and `cancelTicket` actions with a `ticketing` role for gate staff, cancellation e-mails (`EVENT_CANCELLED` / `TICKET_CANCELLED`, only registered when the project has no template of that name), optional reimbursement codes (`ReimbursementCodePlugin`, `DISCOUNT_CODE_SECRET`) and an Admin UI plugin with events and gate control (`@unchainedshop/ticketing/admin-plugin`). Gate staff redeem with `scanTicket(tokenId, productId, accessKey)`, which refuses with `TicketAccessKeyInvalidError`, `TicketWrongEventError`, `TicketCanceledError`, `TicketAlreadyRedeemedError` or `TicketNotRedeemableError` (with a `reason`) and emits `TICKET_REDEEMED`. See the Event Ticketing guide for the wiring.
- **Ticket productions in the Admin UI:** a production (CONFIGURABLE_PRODUCT tagged `ticket-production`) bundles dates and ticket categories as one tokenized product per start and category. The ticketing plugin creates and edits productions, dates, categories, images and sale rules (`createTicketProduction`, `updateTicketProduction`, `publishTicketProduction` / `unpublishTicketProduction`, `addTicketPerformance`, `updateTicketPerformance` (reschedule), `removeTicketPerformance`, `cancelTicketPerformance`, `addTicketCategory`, `updateTicketCategory`, `removeTicketCategory`, `removeTicketProduction`, `syncTicketProduction`; `ticketProductions` / `ticketProductionsCount`, `ticketEvents(productionId, standalone)`, `ConfigurableProduct.ticketProduction`, `TicketEvent.saleRules` / `ownSaleRules` / `overridden`, `updateTicketEvent(event.saleRules)`), and its Admin UI plugin gets a production list, a New production page and a production editor, so CMS-based event forms and syncs are no longer needed for tickets. The Admin UI SDK exports `Form` from `@unchainedshop/admin-ui/form`, so plugins can use the form fields.
- **Gate Control replaces scanner apps:** Gate Control and the event page use the Admin UI components (tables, switches, buttons, tabs, the admin-ui dialogs); door staff can cancel tickets (with `cancelTicket`) and export the attendee list at the gate. MIGRATION step 13 lists how to retire storefront scanner pages.
- **Ticket issuer:** `TicketWarehousingPlugin` / `createTicketWarehousingPlugin({ ticketMeta })` from `@unchainedshop/ticketing/warehousing/ticket` (adapter key `shop.unchained.warehousing.ticket`) issues one off-chain ticket per seat with atomic serial numbers per event (`passes.reserveTicketSerials`), shows stock from `tokenization.supply`, lets tickets be redeemed within a configurable entry window around the event start (`entryOpensMinutesBefore`, `entryClosesMinutesAfter`, `serialOffset`) and stores per-seat data from the `ticketMeta` hook, such as `attendeeName`, in `token.meta`.
- **Ticket sales within supply and sale rules:** `validateTicketOrderPosition` / `createTicketOrderPositionValidator({ getSaleRules })` for `options.orders.validateOrderPosition` refuses tickets of cancelled events (`TicketEventCancelledError`), keeps issued tickets, pending orders and the current cart within the supply (`TicketSoldOutError`) and applies `onSale`, `salesStart`, `salesEnd` and `maxPerOrder` (`TicketNotOnSaleError`, `TicketSaleNotStartedError`, `TicketSaleEndedError`, `TicketOrderLimitExceededError`).
- **Organizer scope:** `withTicketing(options, { canAccessEvent })` (or `createTicketingRoles({ canAccessEvent })`) limits non-admin staff to their events in lists, lookups, redemption, cancellation and event editing.
- **Ticketing events and helpers:** `TICKET_REDEEMED`, `TICKET_CANCELLED` and `TICKET_EVENT_CANCELLED` (`TicketingEventTypes`); `buildTicketScanPayload` / `parseTicketScanPayload` for one QR code format across PDF and wallets; `getTicketEventDetails`, `TicketEventProperty`, `isWithinEntryWindow`, `getTicketStatus`; `buildTicketsPdfUrl`, `buildWalletPassUrls` and `getTicketAttachments` for ticket links and e-mail attachments; `getTicketingPaths()`.
- **Gate Control for several events, QR codes only from the camera:** one gate can admit several events (for example all categories of a performance, kept in the URL as `?event=a,b`). The camera only accepts ticket QR codes (ticket id and access key), and `scanTicket(tokenId, productId, accessKey)` refuses a code whose access key no longer matches the ticket with `TicketAccessKeyInvalidError` (issued before a transfer, or forged); serial, name and order-number matches are marked as found by search and never redeemed without a tap. `scanTicket` refuses a ticket cancelled while it is scanned, and `cancelTicket` one redeemed while it is cancelled (`cancelTicketWithDiscount(tokenId, { refuseRedeemed })`, `passes.cancelTicket(tokenId, { onlyValid })`), so a ticket is not both admitted and reimbursed.
- **`Token.order`:** the order a token was issued for, resolved through its order position and `null` when the viewer may not view that order (`viewOrder`). The Admin UI token list and detail link orders through it instead of `ercMetadata.orderId`, which the built-in adapters no longer serve.
- **Ticket renderers guide:** step-by-step PDF (react-pdf), Apple Wallet (passkit-generator) and Google Wallet renderers, including certificate conversion, pass updates and expiring Google passes. The ticketing example seeds a ticket issuer, a demo event and a gate staff account, and its tests buy, redeem and cancel tickets.
- **Checkout reservations for discounts:** discount adapters can implement `reserveForCheckout()`. `checkoutOrder` calls it before the payment starts and releases the reservation once the order status is saved, so concurrent checkouts cannot spend the same limited credit twice.
- **Filter products by type:** `Query.products` and `Query.productsCount` accept an optional `type: ProductType` argument, and `ProductQuery` a `type` filter (e.g. to list tokenized products).
- **`viewTokens` rules see the product:** `TokenizedProduct.tokens` and `tokensCount` pass the product to the `viewTokens` check, like the other type resolvers pass their root object, so custom roles can grant token visibility per product.
- **Enrollment suspension, scheduled termination, plan changes and minimum commitments:** `suspendEnrollment(enrollmentId, resumeAt)` suspends an enrollment, optionally until `resumeAt`. `terminateEnrollment(enrollmentId, reason, comment)` stores a cancellation reason and, when the adapter's new `terminationDate()` returns a later date, sets `expires` instead of terminating right away; a repeated termination never postpones it. Admins set or clear `expires` directly with `updateEnrollment(expires)` (a date that has passed terminates right away). `updateEnrollment` also changes the plan of an active enrollment when the adapter's new `transformPlanToNewPlan()` accepts it (the licensed adapter does): billed periods stay, the next period follows the new plan. Plan products take `minimumCommitmentPeriods`; enrollments store `contractStartDate` and `minimumCommitmentEnd`, and `terminateEnrollment` never ends them earlier. The order generator applies due terminations, expiries and resumes before it bills. New events `ENROLLMENT_SUSPEND`, `ENROLLMENT_RESUME`, `ENROLLMENT_PLAN_CHANGE` and `ENROLLMENT_TRIAL_ENDING` (module option `trialEndingNoticeDays`, default 3); `registerEnrollment` takes `terminationDate` and `transformPlanToNewPlan`.
- **Box office:** `BoxOfficePlugin` from `@unchainedshop/ticketing/payment/box-office` (adapter key `shop.unchained.payment.box-office`) marks door sales as paid at checkout. The new `sellAtBoxOffice` action (granted to the `ticketing` role) decides who gets it: `withTicketing` wraps `options.payment.filterSupportedProviders` so staff get the box office providers first and customers never, and the adapter refuses to charge orders of other users. **Ticketing → Box Office** in the Admin UI sells tickets on the staff member's account with optional attendee names per seat and buyer details, and admits them right away.
- **Ticket sales report:** `ticketSalesReport(from, to)` (action `viewTicketSalesReport`, administrators by default) returns the confirmed orders of a period with tickets and revenue per performance and category, per payment provider and per currency; **Ticketing → Sales Report** shows it with CSV downloads. The `TICKET_SALES_REPORT` worker e-mails it with CSV files (template `TICKET_SALES_REPORT`), scheduled with `createTicketingPlugin({ salesReport: { schedule, recipients } })`. `buildTicketSalesReport` and `buildSalesReportCsv` are exported.
- **Ticket category names and ticket data:** `TicketEvent.categoryTitle(forceLocale)` returns the text of the production's category option (else the stored category), and the Admin UI shows it. `getTicketDetails(token, unchainedAPI, { locale, scanBaseUrl })` collects what a ticket shows (texts, event, category name, price as ordered, status, attendee, serial, QR payload) for your PDF and wallet renderers; the renderers guide uses it.
- **Shared Admin UI submenus:** plugins with the same `navigation.label` share one submenu, ordered by the `sortOrder` of their entries.
- **Permission checks outside of requests:** `roles.getConfiguredRoles()` from `@unchainedshop/api` returns the roles instance of the platform, so adapters and workers check actions with `userHasPermission({ userId, user, modules }, action, [])` instead of role names.
- **Stop the platform without exiting:** `startPlatform()` also resolves to `shutdown()`, which stops the work queue, plugins, event emitter, GraphQL server, audit log and database like the `SIGTERM` / `SIGINT` handlers, but leaves the process running. Every call returns the same promise; once it has started, the platform's signal and error handlers no longer exit the process.
- **`@unchainedshop/api` no longer depends on `@unchainedshop/mongodb`:** its resolvers take the address and contact types from the core packages, as the layer rules require.
- **Fetch handler and plain Node.js server:** `createFetchHandler()` from `@unchainedshop/api/fetch` (Bun, Deno) and `connect()` from `@unchainedshop/api/node`. `@unchainedshop/api` no longer depends on `@whatwg-node/server`.
- **One request context type:** `UnchainedRequestContext` from `@unchainedshop/core`; plugin routes get `PluginHttpRequestContext` with `user` and `roles` and check permissions without casts.
- **Faster Admin UI, every route audited:** Admin UI files skip the request context (70–100% more requests per second) and `_next/static` is cached as immutable. MCP, chat, plugin routes and your own routes run as the user of the request, so their events carry it.
- **Cart and media services:** `services.orders.selectDeliveryProvider` / `selectPaymentProvider` and `services.files.resolveMediaFiles` hold the logic of the cart provider mutations and the MCP media tools.

### Fixed
- **Work expires 30 days after it is scheduled** (`@unchainedshop/core-worker`): work scheduled further ahead was deleted before it ran. Migration `20261104120100` adds `expires` to existing work.
- **Confirming and rejecting an order run once** (`@unchainedshop/core`): concurrent `confirmOrder` / `rejectOrder` calls no longer send the delivery and mint the tokens twice, or reject an order that was just confirmed (#817).
- **A guest login keeps the account's bookmarks** with `mergeUserCartsOnLogin: false` (`@unchainedshop/core`, #816).
- MCP `WORKER_PROCESS_NEXT` returns the work it processed (`@unchainedshop/api`).
- **Enrollment periods keep their wall-clock time across DST** (`@unchainedshop/core-enrollments`): `addToDate` runs on `Temporal` instead of a vendored date-fns build, which added years before weeks/days and kept the hour shifted when that intermediate date fell into a daylight-saving gap (e.g. 02:57 became 03:57); month-end clamping and exact hour arithmetic are unchanged.
- **Datatrans credential validation works** (`@unchainedshop/plugins`): `validate()` hex-decoded `valid-<timestamp>`, which is not hex, so it sent an empty `refno` that Datatrans rejects and stored payment credentials never validated; it now sends `valid-<timestamp>` as is.
- **MinIO link uploads keep the remote content type** (`@unchainedshop/plugins`): `uploadFileFromURL` read the response header as a property of `Headers`, so files without a known extension were stored without a type.

- **Organizer-scope denials are audited:** a ticketing action outside the organizer scope is denied through the new `acl.denyAction`, so it emits `ACL_DENIED` with its schema coordinate like any failed permission check.
- **Audit users always name someone:** OCSF users without a login are `anonymous` (type Unknown) for requests and the engine (`OTEL_SERVICE_NAME`, type System) otherwise, instead of an empty object; a failed login by e-mail records the address.
- **Price flags:** `Order.total`, `OrderItem.total`, `OrderItem.unitPrice` and the discount totals set `isNetPrice` and `isTaxable` like the simulated prices (`isNetPrice` follows `useNetPrice`, `isTaxable` is whether the price contains tax, also negative tax of a discount); before they were always `false`. `OrderDiscount.total(useNetPrice: true)` returns the net amount instead of ignoring the argument.
- **`OrderDelivery.fee` and `OrderPayment.fee`** were always `null`; they return the gross amount the order charges for the delivery / payment.
- **Simulated delivery prices are taxed:** the CH / EU / UK / US delivery tax adapters only activated with an order delivery, so `DeliveryProvider.simulatedPrice` returned untaxed fees. A price simulated for an order (`simulatedPrice(orderId)`) is taxed at the delivery address of the order, like the cart; before, the adapters fell back to the billing address.
- **Request currency:** the default currency of the request country (`x-shop-country`) was never read, so requests fell back to the default currency and `catalogPrice` / `simulatedPrice` returned `null` for countries with another currency.
- **Buyer contact at the gate:** the new `viewUserContactInfos` action lets a user read `User.primaryEmail` and `User.lastContact` without `viewUserPrivateInfos`. The `ticketing` role grants it for holders of tickets of events in scope that start within the next 24 hours or started in the last 12 hours, and Gate Control shows the buyer's e-mail and phone on the ticket, in the attendee list and in the CSV export.
- **Admin UI plugins share the host contexts:** SDK components and hooks in plugins read their own copies of the admin-ui contexts, so `useModal`, `useApp` and `useAuth` returned defaults (the ticketing Cancel Event dialog failed with "No ModalContext/ModalWrapper ancestor found"). The contexts with host providers are now shared, and the SDK exports `FormWrapper`, `LocaleWrapper`, `SelectOptions`, `useApp`, `useAuth`, `useFormatDateTime`, `ProductTextsForm` and `ProductMediaForm` so plugin pages can look like the rest of the Admin UI.
- **ERC metadata leaked token data:** the public ERC metadata route served `token.meta` (for example the order id) and, for ERC-721, looked tokens up by contract address, so it could serve another product's token. See the breaking change above.
- **Bulk import of tokenized products:** product `CREATE` / `UPDATE` payloads declare `specification.tokenization` and accept `published` as a date or a date string.
- **Tickets PDF links with `otp`:** the magic-key rule only checked the `x-magic-key` header, so the `/rest/print_tickets?orderId=…&otp=…` links in e-mails always answered `403`. It accepts the `otp` parameter as well (timing-safe), and token rules find the order through the order position when `meta.orderId` is missing.
- **Apple PassKit web service:** device registration, unregistration, pass updates and the log endpoint answered `404` under the default `/rest/apple-wallet` path, because the handler read the endpoint from the wrong path segment. They use route parameters now, compare the `ApplePass` authorization timing-safe, reject a registration without a push token (`400`) and stream the stored pass file instead of fetching it from the engine's own public URL.
- **Apple pass refresh:** every redemption and cancellation re-checked all stored passes against all tickets, loading every ticket. Now only the ids of passes that are still valid are loaded and only passes of tickets redeemed or cancelled since are rendered again; concurrent calls (one per ticket of a cancelled event) share one run, and `invalidateAppleWalletPasses(unchainedAPI, token)` refreshes just that ticket's pass. Each push also opened a new APNs HTTP/2 session that was never closed.
- **Upgrade skill links:** the Minimal, Ticketing and OIDC example links of the `upgrade-unchained` skill pointed to files that do not exist.
- **Express plugin routes send their response:** routes mounted from the plugin registry (payment webhooks, file uploads, bulk import, ERC metadata, back-channel logout) ran their handler but never wrote the response on Express, so requests hung until they timed out. Fastify was not affected.
- **Token revocation works on the first call:** `logoutAllSessions`, back-channel logout and user deletion increment `tokenVersion`, but a missing field was treated as `1` while `$inc` also produced `1`, so the first revocation of a user invalidated nothing. Soft-deleted users are now rejected by the context resolver as well.
- **Revoked impersonation tokens stay revoked:** the `imp` claim was trusted even when the token itself was rejected, so `stopImpersonation` with a revoked impersonation token still logged the impersonator back in. The impersonator is now only taken from a token that is still valid.
- **OIDC subject mapping:** `OIDCProviderConfig.userIdFromSubject(sub, claims)` maps a provider's `sub` claim to the Unchained user id (default: `sub`). Back-channel logout and inbound OIDC access tokens both use it. Previously both looked users up by the raw `sub`, so with the `${clientId}:${sub}` ids used by `examples/oidc` a back-channel logout returned 200 and revoked nothing. The examples now configure the mapping.
- **ERC metadata routes on Fastify:** the route used Express-only optional-segment syntax (`{/:tokenFileName}`), so `/erc-metadata/:productId/:tokenFileName` never matched on Fastify. It is now registered as two explicit routes.
- **`UNCHAINED_COOKIE_SAMESITE=0`:** the documented value to omit the SameSite attribute was mapped to `false` and then replaced by the `lax` fallback. It now yields `sameSite: false`.
- **`@unchainedshop/plugins` manifest:** removed `main`/`types`, which pointed at a deleted `lib/plugins-index.*`. The package only has subpath exports (`@unchainedshop/plugins/presets/all`, `…/payment/stripe`, …).
- **Examples:** all examples now `await connect(...)` (it is async since v5). The oidc and ticketing examples register `SendMessagePlugin`, because their seeds create a `send-message` delivery provider that the base preset does not include.
- **Fastify with `@fastify/oauth2` starts again:** `connect()` registered `@fastify/cookie` whenever it was not registered *yet*, but plugins registered earlier (like `@fastify/oauth2`) only load on `ready` and bring their own cookie plugin, so Fastify refused to start (`The decorator 'serializeCookie' has already been added!`). `connect()` now decides after the previously registered plugins have loaded.
- **OIDC keys via discovery:** without an explicit `jwksUri`, OIDC providers were verified against `${issuer}/.well-known/jwks.json`, which Keycloak and Zitadel don't serve, so their bearer tokens and back-channel logout tokens never verified. The engine now uses the `jwks_uri` from the issuer's OIDC discovery document (falling back to the old location). Valid OIDC bearer tokens also no longer log `Token verification error` at error level on every request.
- **ERC metadata for unknown tokens:** answers 404 instead of a 503 from a `TypeError`.
- **OIDC example:** the first login of a new SSO user failed, because `createUser` returns the new user id and the example passed that id to `login()`. The Keycloak integration now reads client roles from the verified access token (Keycloak doesn't put them into the ID token by default, so SSO users had no permissions), checks the issuer of MCP bearer tokens, and relies on OIDC discovery. `test-mcp-oauth` registers clients without the `openid` scope Keycloak rejects and sends the `Accept` header MCP requires. The README documents the Keycloak and Zitadel setup (roles, back-channel logout, audience, MCP client registration).
- **Admin UI plugin examples build:** the bookmark-manager plugin of the kitchensink examples imports `useProducts` from `@unchainedshop/admin-ui/modules/product` (provided by the Admin UI at runtime) instead of the unbuilt `@unchainedshop/client`, and `build:plugin` installs the plugin's dependencies first, so `npm run dev` works on a fresh checkout.
- **`@unchainedshop/client` builds again:** TypeScript 6 rejected its `moduleResolution: node`, which hid two imports through the Admin UI-only `@/` alias. `useRecentExports` accepts an optional `formatDateTime` instead of importing Admin UI internals.
- **Admin UI:** anonymous visitors of protected pages see the loading state until they are redirected to the login page, instead of rendering the page and firing queries that fail with `NoPermissionError`.
- **Ticketing example tests** run against the example again (`npm run test:run:integration`); the old tests asserted an outdated response format against another database.
- **Timing tests** measure CPU time instead of wall-clock time and no longer fail when the test runner executes other files in parallel.
- **Admin UI plugin SDK:** plugins importing `@unchainedshop/admin-ui/ui`, `/modal`, `/form` or `/providers` failed to load in the browser (`Dynamic require of "react" is not supported`), because the SDK build left a `require("react")` from the bundled CommonJS `use-sync-external-store` (Headless UI, recharts). The SDK is now built with the same external handling as plugin bundles. `Table` and `MediaAvatar` are exported from `@unchainedshop/admin-ui/ui` for plugins.
- **Admin UI roles editor:** ticking a role replaced the selected roles with a boolean and crashed the form, so roles could not be changed. The multi-select `ChoicesField` now keeps an array.
- **Admin UI token invalidation** asked to confirm deleting a payment provider; it now asks to invalidate the token.
- **Admin UI lint** passes again: generated GraphQL types and the SDK shim stubs are no longer linted.
- **ETH minter stock and serial numbers:** issued tokens were looked up by `contractAddress: contractStandard`, which never matched, so tokenized products never sold out and every ERC721 order numbered its tokens from 1 again. Tokens are now counted per product (and token id for ERC1155).
- **ERC metadata localization:** the `localization.uri` of the ETH minter now contains the `{locale}` placeholder ERC-1155 wallets substitute, instead of the locale of the request.
- **Invalidating an invalidated token** answers `TokenWrongStatusError` instead of an internal error, also when two requests race.
- **Plan configuration is no longer copied from the cart item:** the default enrollment adapter used to forward `orderPosition.configuration` into the new enrollment's plan, so a cart item configuration leaked onto the enrollment even when no enrollment adapter asked for it. The default now returns no configuration; only an enrollment adapter's `transformOrderItem` can set it.
- **Enrollments expire and keep their number:** `processEnrollment` never terminated an `ACTIVE` enrollment past its `expires`, and every transition to `ACTIVE` (also from `PAUSED`) assigned a new `enrollmentNumber`.
- **Enrollments with an unsupported plan:** `createEnrollment` and `updateEnrollment(plan)` for a plan no enrollment adapter handles answered an internal error, and `createEnrollment` left an `INITIAL` enrollment behind. They now answer `EnrollmentPlanNotSupportedError` / `EnrollmentPlanChangeNotSupportedError` before anything is stored.
- **`Enrollment.country`** was resolved through the currency loader.
- **Redis event emitter delivers to every subscriber:** `RedisEventEmitter` only kept the callback of the first `subscribe()` per event, so later subscribers of the same event (for example a second plugin listening to `ORDER_CHECKOUT`) never received it. Each event now reaches all of its subscribers.
- **Stripe customers and intents:** a failed customer search was swallowed and created another Stripe customer, so every hiccup left a duplicate; the error is now reported. Payment and setup intents take amount, currency, customer, receipt e-mail and the order ids in `metadata` from the order, so values in `transactionContext` can no longer override them (other options and custom metadata keys are still passed to Stripe). The plugin is skipped when the `stripe` package cannot be initialized, instead of failing at the first payment.
- **Server errors no longer leak details:** a failing plugin route, or a request context that cannot be created (Fastify sent the error message), answers a generic `500` and logs the stack.
- **Fastify:** MCP over HTTP/2 and `HEAD /graphql` answered `500`.
- **Admin Copilot with OpenAI models:** MCP tool schemas used `propertyNames: {}`, which `@ai-sdk/openai` rejects.
- **`removeOrder`** deletes the positions, payments, deliveries and discounts of the cart; before it left them behind, delivery addresses included.
- **MCP actions match GraphQL:** users `REMOVE` runs the `deleteUser` cleanup, filter `REMOVE` unlinks the filter from assortments, `SIMULATE_PRICE_RANGE` prices the variants, `GET_SIBLINGS` returns the products of the same assortments, and the quotation actions keep a stored quotation context when none is given.
- **Carts can no longer change while they are checked out:** a cart mutation running during `checkoutCart` (or a payment webhook) changed the positions after the amount was charged, so the order was confirmed with items or a total nobody paid for. Cart mutations, the login cart merge and the checkout now share the order lock; a cart mutation or `checkoutCart` that cannot get it answers `OrderLockedError`, and a login does not merge the guest cart into a locked cart. `updateCartItem`, `removeCartItem` and `removeCartDiscount` read the item under the lock, so concurrent changes no longer slip past `validateOrderPosition` limits. A payment webhook racing `checkoutCart` no longer processes the order a second time.

## v5.0.0-alpha.11 (2026-09-23)

alpha.6 skipped to re-align engine version with admin-ui.

### Breaking

- **Net order pricing (#611):** Order category balances (ITEMS, DELIVERY, PAYMENT, DISCOUNTS) now exclude tax; separate TAXES rows contribute to the gross total — matching the product, delivery, and payment pricing sheets. `OrderPricingSheet` drops its special-case gross/net/total overrides and inherits correct `BasePricingSheet` arithmetic. A startup migration (`20260907120000`) converts persisted orders by adding offset rows (preserving original rows and audit metadata). See `MIGRATION.md`.
- **Startup migrations are worker-only and non-fatal (#784):** Migrations run in `setupWorkqueue` on worker-enabled instances only, before the queue managers start; `disableWorker` and `UNCHAINED_DISABLE_WORKER` skip them. A failed migration stops the remaining sequence without recording it as completed and is logged, but startup continues; the next start resumes after the last completed migration. `runMigrations()` now propagates errors, so direct callers must handle rejection. There is no distributed migration lock.

### Improvements

- **Order relation DataLoaders (#785):** Added batch loaders for order deliveries, order payments, order positions, order discounts, and enrollment-by-order lookups — ported from v4.8.x.
- **`unchained` CLI restored (#785):** The `unchained download-llm-docs` CLI binary is back in `@unchainedshop/platform`, ported from v4.8.x.
- **Docker hardening:** Dockerfiles for docs and kitchensink now run as non-root, pin Node 26.8, use exec-form CMD, and shell-free healthchecks.
- Upgraded `nodemailer`.
- Documentation refresh: pruned obsolete docs, validated GraphQL examples in CI, aligned runtime requirements on Node 26.
- Fixed async discount permissions, enrollment service binding, and event report date ranges.
- Admin UI: repaired 8 drifted e2e specs (all 37 now green), added Admin UI e2e CI workflow (Cypress).
- CI: replaced root Jenkinsfile with Forgejo Actions, running on the rootless CI tier.

## Major Breaking Changes

### Plugin System Modernization
- **REMOVED**: All legacy adapter exports from plugin files. Use new `*Plugin` exports instead:
  - `Invoice` → `InvoicePlugin`
  - `InvoicePrepaid` → `InvoicePrepaidPlugin`
  - `Datatrans` → `DatatransPlugin`
  - `Stripe` → `StripePlugin`
  - `Post` → `PostPlugin`
  - `SendMessage` → `SendMessagePlugin`
  - `PickUp` → `PickMupPlugin`
  - `GridFS` → `GridFSPlugin`
  - `Store` → `StorePlugin`

- **REMOVED**: `Director.registerAdapter()` method from all 14 Directors. Use preset registration functions (`registerBasePlugins()`, `registerAllPlugins()`) or `pluginRegistry.register()` instead.

- **REMOVED**: Default exports from `@unchainedshop/plugins/presets/base.js` and `all.js`. Import named registration functions instead.

- **REMOVED**: `PluginRegistry.registerAdapters()` method (was deprecated and non-functional).

### GraphQL API Changes
- **REMOVED**: Deprecated mutations (replaced by cart-based mutations in v4):
  - `setOrderDeliveryProvider` → use `updateCart`
  - `setOrderPaymentProvider` → use `updateCart`
  - `updateOrderDeliveryShipping` → use `updateCartDeliveryShipping`
  - `updateOrderDeliveryPickUp` → use `updateCartDeliveryPickUp`
  - `updateOrderPaymentInvoice` → use `updateCartPaymentInvoice`
  - `updateOrderPaymentGeneric` → use `updateCartPaymentGeneric`

- **REMOVED**: `OrderDeliveryPickUp.pickUpLocations` field. Use `DeliveryProviderPickUp.pickUpLocations` instead.

- **REMOVED**: Router export aliases:
  - `expressRouter` → use `adminUIRouter` from `@unchainedshop/api/express`
  - `fastifyRouter` → use `adminUIRouter` from `@unchainedshop/api/fastify`

### Authentication (Stateless JWT)
- **CHANGED**: Authentication moved from stateful Express/Passport sessions to stateless JWTs (HS256, signed/verified with `jose`). Server-side session storage — `express-session`, `@fastify/session`, `passport`, and the bundled MongoDB session store — has been removed. **All existing sessions are invalidated on upgrade; clients must re-authenticate.**
- **REMOVED**: `express-session`, `@fastify/session`, `passport`, and `jsonwebtoken` dependencies. `cookie-parser` is now a required peer dependency. The `sessions` collection is no longer used.
- **NEW (required)**: `UNCHAINED_TOKEN_SECRET` must be set and be at least 32 characters (256 bits) or token signing/verification throws. Optional `UNCHAINED_TOKEN_EXPIRY_SECONDS` (default `3600`, previously effectively 7 days) and `UNCHAINED_TOKEN_ISSUER` (default `unchained-engine`).
- **CHANGED**: Token revocation is stateless via a `User.tokenVersion` counter — incrementing it invalidates every outstanding token for that user. `modules.users.markDeleted` now bumps `tokenVersion` instead of deleting session rows.
- **CHANGED**: Default cookie `SameSite` changed from `none` to `lax` (CSRF hardening). Set `UNCHAINED_COOKIE_SAMESITE=none` if you rely on cross-site/embedded auth flows.
- **CHANGED**: `signAccessToken()` and `verifyLocalToken()` are now async.
- **CHANGED**: `Mutation.logoutAllSessions` return type changed from `LogoutAllSessionsResponse!` to `SuccessResponse` (no longer exposes `tokenVersion`).
- **CHANGED**: `changePassword` is no longer self-permitted by the default ACL — review custom roles if you relied on this.

### Roles
- **CHANGED**: The global `Roles` singleton is replaced by a `createRoles()` factory that returns an isolated instance per `configureRoles()` call (a default `Roles` instance is still exported). The action map and the `allRoles` lookup in `@unchainedshop/api` remain module-level, so several engines in one process still share their actions and custom roles. The `Role` constructor no longer auto-registers into a global registry and no longer throws on duplicate names; register explicitly via `addRole()` / `configureRoles()`. Default `admin` / `__loggedIn__` / `__all__` roles are no longer created at module import. `UnchainedServerOptions.roles` and `Context.roles` are now typed `RolesInterface` (was `any`).

### Admin UI
- **CHANGED**: Permissions moved from a build-time generated artifact (`generate-permissions.js`, `window.AdminUiPermissions`) to a typed runtime model in `src/modules/Auth/permissionConfig.ts`. The build no longer runs `generate-permissions.js` or emits `public/admin-ui-permissions.js`.
- **CHANGED**: Access control is now **deny-by-default** — routes absent from `ROUTE_ROLES` are denied. Custom pages must be added to `ROUTE_ROLES` or `UNRESTRICTED_PAGES`. Dashboard widgets, mutating controls, and form fields gate on `hasRole()` / `isAdmin()`, and data hooks skip GraphQL queries the user is not authorized for.
- **CHANGED**: 54 UI primitives consolidated into a canonical `src/components/ui/` kit (with `@/components/ui` and `@/components/ui/form` barrels). Importing them from the old `**/common/components/*` / `**/forms/components/*` paths is now an ESLint error. `DeleteButton`, `HeaderDeleteButton`, and `EditIcon` were removed (use `<Button>` variants). The per-domain `use*StatusTypes` hooks were replaced by a generic `useStatusTypes(enumName)`. `classnames` was replaced by `clsx`.

### Server Adapters (Express & Fastify)
- **CHANGED**: `connect()` is now async; its `db` argument and `initPluginMiddlewares` callback were removed in favor of `authConfig` (JWT/OIDC) and `trustProxy` options. Proxy header trust (`x-forwarded-for` / `x-real-ip`) is now opt-in via `trustProxy`. Plugin HTTP routes mount automatically from the plugin registry (`pluginRegistry.getRoutes()`) via WHATWG-Fetch handlers, replacing the per-framework `handler-express.ts` / `handler-fastify.ts` files.
- **REMOVED**: `GRAPHQL_API_PATH` environment variable is no longer read. Configure the GraphQL endpoint path through Yoga options (`graphqlHandler.graphqlEndpoint`). `MCP_API_PATH` is retained.

### Plugins
- **REMOVED**: PayPal Checkout plugin entirely (due to deprecated `@paypal/checkout-server-sdk`). Implement a custom PayPal integration using `@paypal/paypal-server-sdk`.
- **REMOVED**: Braintree payment plugin.

### Leveled Pricing
- **CHANGED**: Product catalog price tiers are now keyed by **`minQuantity`** (inclusive lower bound; base tier `= 0`; the highest tier is open-ended) instead of v4's `maxQuantity` (inclusive upper bound). GraphQL: `UpdateProductCommercePricingInput.maxQuantity` **removed** (use `minQuantity`); `PriceLevel.minQuantity` added and `PriceLevel.maxQuantity` is now derived/nullable for display; `ProductCatalogPrice.minQuantity` replaces `maxQuantity`. Bulk-import/export product price columns use `minQuantity`.
- **AUTOMATIC MIGRATION**: an idempotent startup migration (`20260611120000-pricing-maxquantity-to-minquantity`) converts existing `commerce.pricing` per `(countryCode, currencyCode)` — no operator action required; safe to re-run. **Update any storefront/client/import code that wrote `maxQuantity` to write `minQuantity`.**

### Event System
- **CHANGED**: the Redis and AWS EventBridge emit adapters no longer self-register on import. Register the transport explicitly before `startPlatform`: `import { setEmitAdapter } from '@unchainedshop/events'; import { RedisEventEmitter } from '@unchainedshop/plugins/events/redis'; setEmitAdapter(RedisEventEmitter());`
- **NEW**: optional `EmitAdapter.shutdown()` — implemented by the redis/eventbridge adapters to close long-lived connections; called by `startPlatform` on graceful shutdown.

### Dependencies & Integrations
- **CHANGED**: Upgraded to `graphql` ^17 across the workspace, executed through the graphql-js reference engine (`useEngine` inserted as the first Yoga plugin). `@unchainedshop/api` declares a non-optional `graphql` peer `>=16.14 <18`.
- **CHANGED**: MCP integration migrated to the split `@modelcontextprotocol/server` v2 (optional peer `>=2 <3`, replacing the monolithic v1 SDK). The `/mcp` endpoint is now stateless — a fresh `McpServer` is built per request from the authenticated context.
- **CHANGED**: `@parse/node-apn` (Apple Wallet push in `@unchainedshop/ticketing`) is now an **optional** peer dependency, loaded via guarded dynamic import. Install it only if you send pass push notifications.
- **CHANGED**: Dependency cleanup — declared previously-phantom dependencies, and dropped `safe-stable-stringify` (logger now ships its own cycle/BigInt-safe `safeStringify`) and `@kontsedal/locco` (checkout now uses a MongoDB-backed order lock on the same `locco-locks` collection, no migration).

## New Features & Improvements

### Authentication & Security
- **NEW**: `Mutation.logoutAllSessions` invalidates all of a user's JWTs by bumping the token version.
- **NEW**: OIDC inbound token verification (remote JWKS) and an OpenID Connect Back-Channel Logout 1.0 endpoint (`POST /backchannel-logout`) with full `logout_token` signature verification.
- **NEW**: Security audit events `ACL_DENIED` and `ACL_GRANTED_SENSITIVE` for monitoring denied and sensitive permission grants.
- **CHANGED**: Admin impersonation now travels inside the JWT (`imp` claim) instead of session state.

### Developer Experience
- **NEW**: Restored the `unchained download-llm-docs` CLI from v4.8.x. Downloads versioned docs and maintains an index in `CLAUDE.md` / `AGENTS.md` (including legacy lowercase `agents.md`).
- **NEW**: `registerX(...)` plugin authoring factories (re-exported from `@unchainedshop/core`) — author a custom adapter of any director type in one typed call (`registerPaymentProvider`, `registerDeliveryProvider`, `registerProductPricing`, `registerOrderDiscount`, `registerWorker`, `registerFileAdapter`, `registerQuotation`, `registerEnrollment`, …). They build and register the `IPlugin` for you; `pluginRegistry.register()` remains the low-level primitive. See the [Plugin Factories](https://docs.unchained.shop/extend/plugin-factories) docs.
- **NEW**: `@unchainedshop/client` package — installable React/Apollo GraphQL hooks with per-module subpath imports (e.g. `@unchainedshop/client/product`), generated from the admin-ui hooks, for building custom storefronts and admin tools. Peer dependencies: `@apollo/client` ^4, `graphql` ^16, `react` >=18.
- **NEW**: Pluggable logger context — `setLogContextProvider()` merges request-scoped fields (e.g. OpenTelemetry `trace_id` / `span_id`) into every JSON log line, as in v4.8.28: fields passed to the log call win, `timestamp`/`level`/`name`/`message` are protected, `null` unregisters and provider errors are swallowed.
- **NEW**: `Query.registeredEventTypes: [String!]!` lists all registered event type names (gated by `viewEvents`).

### Tax
- **NEW**: EU, UK, and US tax plugins with bundled, era-based rate tables and country presets (`registerEuTaxPlugins`, `registerUkTaxPlugins`, `registerUsSalesTaxPlugins`). EU covers destination-based VAT for all 27 member states with per-category rates; categories are selected via a `eu-tax-category:<name>` product tag or delivery provider.
- **CHANGED**: Swiss VAT rates moved out of code into a bundled `ch-tax-rates.json` table (ESTV source metadata, era history back to 2001), sharing the new era-based tax helpers. See the `update-tax-rates` maintenance workflow.

### Admin UI
- Added Cypress e2e suites for enrollments, quotations, and tokens, and reduced flakiness (lower retries, real support entrypoint, `cy.selectLocale()` command).

### Documentation
- **NEW**: AI Integration docs section (MCP server reference with 9 tool categories, Admin Copilot setup, AI FAQ) and auto-generated `/llms.txt` + `/llms-full.txt` for LLM/crawler consumption.
- Added a comprehensive GraphQL API reference and an RBAC permissions reference (126 actions documented), plus server-setup, testing, seed-data, and contributing guides.

### Performance & Dependencies
- **CHANGED**: Order items, discounts, payment, delivery, and enrollment GraphQL fields now use batch loaders. Item and discount ordering retains the stable `created` / `_id` sort. Permission enumeration skips further rules for actions already granted.
- **CHANGED**: `@unchainedshop/utils` now uses `awesome-phonenumber` instead of `libphonenumber-js` for phone-number normalization and country-code/subscriber splitting — the same Google-metadata validation at ~0.74 MB installed versus ~12 MB (a ~94% cut in the single largest production dependency of a minimal install). The public helpers `normalizePhoneNumber` and `phoneNumberToParts` are unchanged and remain synchronous.

### Reliability
- **FIXED**: Ported ticket cancellation's product metadata update and GridFS upload preflight support for tracing headers from v4.8.x.
- **FIXED**: Bulk-import tests await worker completion; memoization tests explicitly control in-flight completion; timing-equality tests compare alternating measurement rounds. Forgejo jobs use Node 26.8.2, MongoDB 8.2.12, and checksum-verified Trivy 0.74.0, with plain Docker docs publishing and blocking engine tests.
- **FIXED**: Deterministic-selection queries now carry a stable `_id` secondary sort key (its direction mirroring the primary key), so results no longer fall back to MongoDB's undefined tie-break order when the primary key ties. This covers current-cart selection, localized-text resolution (backing every product/assortment/filter/media/variation text loader), default delivery/payment/warehousing provider selection, product currency-rate and SKU lookups, stored payment-credential selection, and assortment/product-media display ordering — removing a class of order-dependent nondeterminism (e.g. the default-provider inheritance and Datatrans checkout flakes).

## Migration Guide
See [MIGRATION.md](./MIGRATION.md#v4--v5-breaking-changes) for detailed migration instructions.

---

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

## Patch
- **Work expires 30 days after it is scheduled** (`@unchainedshop/core-worker`): the work queue deleted work 30 days after `created`, so work scheduled further ahead was deleted before it ran. Migration `20261104120100` adds `expires` to existing work. See `MIGRATION.md`.
- **Confirming and rejecting an order run once** (`@unchainedshop/core`): `confirmOrder` and `rejectOrder` read the order again under their lock, so concurrent calls no longer send the delivery and mint the tokens twice, or reject an order that was just confirmed (#817).
- **A guest login keeps the account's bookmarks** (`@unchainedshop/core`): with `mergeUserCartsOnLogin: false`, logging in from a guest session without bookmarks deleted all bookmarks of the account (#816).
- MCP `WORKER_PROCESS_NEXT` returns the work it processed instead of answering before it finished (`@unchainedshop/api`).

# Unchained Engine v4.8

## Minor
- **Breaking (MCP deployments): MCP migrated to the MCP TypeScript SDK v2 — the optional peer dependency is renamed from `@modelcontextprotocol/sdk` to `@modelcontextprotocol/server`, shrinking the installed MCP footprint from 94 packages to 3** (`@unchainedshop/api`). The `/mcp` endpoint is now **stateless**: every request is served by a fresh per-request MCP server built from that request's authenticated context, so no `Mcp-Session-Id` is issued or required, `GET`/`DELETE /mcp` return `405`, the abandoned-session memory growth of the old in-process session map is gone, and the endpoint works multi-replica. Cross-user session reuse is now impossible by construction (there are no sessions), while the per-request 401/403 admin wall — including the `WWW-Authenticate`/`.well-known/oauth-protected-resource` metadata — is unchanged. Clients speaking the modern MCP protocol era (2026-07-28, `server/discover`) are now supported alongside the legacy `initialize` era; tool schemas in `tools/list` are otherwise content-identical but declare JSON Schema draft 2020-12 instead of draft-07. Chat no longer needs any `@modelcontextprotocol/*` client package: the shop-configuration resources are read in-process (admin-gated), and tools continue to flow through `@ai-sdk/mcp` (chat deployments still install `@modelcontextprotocol/server`, since the tools are served by the engine's own `/mcp` endpoint). If the new peer is missing, the engine boots with a warning and `/mcp` answers `503` instead of crashing. The express chat handler was aligned with fastify (`stepCountIs(500)`, no hardcoded `temperature`, MCP client closed on all paths). The `/mcp` endpoint is now covered by an integration test suite (raw JSON-RPC + `@ai-sdk/mcp` interop); `zod` ranges in `@unchainedshop/api` and `@unchainedshop/core` narrowed to `^4.2.0`. See `MIGRATION.md`.
- **Filter product-id cache overhauled** (`@unchainedshop/core-filters`, `@unchainedshop/core`, `@unchainedshop/api`): cache rows of removed filter options are pruned; rows carry a generation derived from the filter's `updated` stamp so an overtaken rebuild can neither publish nor retire rows a newer generation already claimed; partial writes never retire rows the live fallback still needs; the mongo cache backend now owns its `filter_productId_cache` collection and indexes (nothing provisions them unless the backend is in use) and evicts its per-process memo on every write/purge. `buildProductIdMap` no longer respreads its accumulator per option (quadratic on large filters) and uses a null-prototyped map, and `filterProductIds` only reads own properties — a `filterQuery` asking for `constructor`/`toString` no longer crashes the search. Filter mutations (`createFilter`, `updateFilter`, `createFilterOption`, `removeFilterOption`) moved into core services that pair the write with cache invalidation — the MCP `updateFilter` tool previously updated without invalidating at all. `LoadedFilterOption.isSelected` is non-nullable again.
- **Era-based regional tax plugins with bundled rate tables** (`@unchainedshop/plugins`): Swiss VAT rates move out of code into `ch-tax-rates.json` (ESTV metadata, era history back to 2001) — also a behavior fix: 2011–2017 orders were previously priced with 2018–2023 rates. New destination-based EU VAT (all 27 member states, per-country era tables with `standard`/`reduced`/`reduced2`/`super_reduced`/`parking` categories), UK VAT (GB/IM/XI) and US statewide sales-tax (50 states + DC) adapters, registered via new opt-in presets `presets/countries/{eu,uk,us}` (`registerEuTaxPlugins()` etc. — deliberately not part of the all-preset, since stacking regional taxers would double-tax). Rate tables are emitted to `lib/` and never fetched at runtime; the repository's `update-tax-rates` skill maintains them against the official sources.
- **graphql 17** across the workspace, executed by the graphql-js reference engine via `@envelop/core`'s `useEngine` (the `@graphql-tools/executor` default drops schema argument defaults for unprovided variables on graphql 17); `graphql-scalars` v2; `@unchainedshop/api` now declares an explicit `graphql >= 16.14 < 18` peer.
- **External dependency reduction:** `p-memoize` + `expiry-map` semantics are provided by `memoizeWithTTL`, exported from `@unchainedshop/utils` (concurrent callers share the in-flight promise, TTL counts from settlement, resolved `null` stays cached, rejections are evicted, per-key `delete()`); `@kontsedal/locco` is replaced by a MongoDB-backed order lock in `@unchainedshop/core-orders` on the same `locco-locks` collection (no migration, same contention semantics, but fail-closed: if the unique index cannot be ensured the module refuses to start instead of handing out locks that do not exclude); `safe-stable-stringify` is replaced by `safeStringify`, exported from `@unchainedshop/logger` (circular references become `"[Circular]"`, shared references serialize normally, BigInt becomes a string; JSON log keys now appear in insertion order instead of sorted), leaving `@unchainedshop/logger` with zero runtime dependencies; `hashids` is replaced by `crypto.randomInt` over the same unambiguous alphabet — order/quotation/enrollment numbers keep their look but are now always 6 characters; existing persisted numbers are unaffected.
- **Ticketing: `@parse/node-apn` is now an optional peer dependency.** PDF-only ticketing setups no longer install its package subtree; Apple Wallet pass-update pushes throw a descriptive error if the package is missing, and a package that is installed but fails to load logs the real load error.
- **Dependency metadata cleanup across all packages.** Every package now declares what it imports instead of relying on npm workspace hoisting: 13 core-\* modules (plus `core`, `api` and `plugins`) declare `@unchainedshop/mongodb`, `core` declares `zod`, `api` declares all 17 core-\* packages it imports, `plugins` declares `@noble/curves`/`@noble/hashes` as optional peers; declared-but-never-imported dependencies were removed. Apps that accidentally imported an undeclared transitive may need to declare it themselves now.
- **Breaking: DocumentDB compatibility mode removed.** `UNCHAINED_DOCUMENTDB_COMPAT_MODE` is no longer read and the `isDocumentDBCompatModeEnabled` / `assertDocumentDBCompatMode` exports have been deleted from `@unchainedshop/mongodb`. Text indexes and `$text` queries now run unconditionally. Supported text-search targets: MongoDB 4.4+, AWS DocumentDB 5.0+ (text search added Feb 2024), AWS DocumentDB 8.0, FerretDB 2.x. **Do not upgrade on AWS DocumentDB ≤4.0 or FerretDB 1.x** — startup will fail.
- **MongoDB index refactor across the whole codebase.** Compound indexes now cover the common filter+sort shapes on `orders`, `order_positions`, `order_payments`, `order_deliveries`, `order_discounts`, `quotations`, `enrollments`, `products`, `product_texts`, `product_variation_texts`, `product_media_texts`, `assortments`, `assortment_texts`, `assortment_media_texts`, `users`, `token_surrogates`, `payment_credentials`, `work_queue`, and the payment/delivery/warehousing provider collections. Missing single-field indexes were added on `order_payments.paymentProviderId`, `order_deliveries.deliveryProviderId`, `enrollments.periods.orderId`, `users.services.web3.verified`, `users.tags`, `users.lastLogin.timestamp`, `token_surrogates.walletAddress`, `currencies.contractAddress`, `media_objects.path`, and the entire `cryptopay_transactions` collection (previously unindexed). Redundant singletons covered by new compounds were dropped, and the unused `order_discounts.trigger` index was removed. See `MIGRATION.md` for the ops-side cleanup needed on existing production databases.
- **Breaking (cryptopay plugin):** `CryptopayTransactionsCollection` and `configureCryptopayModule` are now async — the cryptopay plugin now builds indexes on startup. Callers wiring the plugin directly must `await cryptopay.configure({ db })`.
- New `EVENTS_TTL_SECONDS` environment variable to configure the retention of the `events` collection (previously hardcoded to 2 days).
- New TTL (15 min) on `accounts_webauthn_credentials_creation_requests` — ephemeral challenge records no longer accumulate. Insertions now set a `created: Date` field; existing pre-upgrade records remain until the next manual cleanup.
- Ticketing package no longer registers its own `{meta.cancelled}` index on `token_surrogates` — the index is now owned by `@unchainedshop/core-warehousing` (as part of a composite with `productId`).
- **Breaking:** `modules.warehousing.buildAccessKeyForToken(tokenId)` renamed to `modules.warehousing.buildAccessKeyFromToken(token)`. The function now takes the full `TokenSurrogate` object and returns `Promise<string>` (no longer nullable). This removes an N+1 lookup pattern in token GraphQL resolvers.
- **Breaking (Payrexx plugin):** environment variables `DATATRANS_SUCCESS_PATH`, `DATATRANS_ERROR_PATH`, `DATATRANS_CANCEL_PATH` renamed to `PAYREXX_SUCCESS_PATH`, `PAYREXX_ERROR_PATH`, `PAYREXX_CANCEL_PATH`.
- **Breaking (Stripe plugin):** Stripe API pinned to `2026-03-25.dahlia`; peer dependency widened to `stripe >= 19 < 23`. Upgrade `stripe` to v22 if you depend on this plugin.
- New DataLoader `tokenExportStatusLoader` exposed on the GraphQL context; token type resolvers use it to batch status lookups.
- `services.warehousing.isTokenInvalidateable({ token, product? })` now accepts an optional `product` to skip the redundant lookup in hot paths.
- `Web3Address.nonce` GraphQL scalar changed from `Int` to `String` to match the actual hex/base64 nonce values used in SIWE-style flows.
- ESLint upgraded to v10 across the workspace; Stripe SDK updated alongside.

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
- **Validation errors are reported once** (`@unchainedshop/api`): the graphql-js engine swap also handed graphql's validation rules to `useEngine`, which appends them to the rules yoga already registers, so every operation was validated twice and every validation error came back twice.
- **Product variations keep their order** (`@unchainedshop/core-products`, `@unchainedshop/core`): `ConfigurableProduct.variations` came back in whatever order the bulk importer's parallel inserts landed. Variations now carry a `sortKey`, set from the payload position on import (a later reorder applies) and appended by `modules.products.variations.create`; `findProductVariations` sorts by it and variations without one sort first until the next import.
- **`SimpleProduct.simulatedDispatches` and `simulatedStocks` return every provider pair once and honour `deliveryProviderType`** (`@unchainedshop/core`, `@unchainedshop/api`): the services appended the accumulated result to itself for every delivery provider, so n delivery providers produced 2ⁿ−1 rows, and the resolvers never passed `deliveryProviderType` on. The result now has one row per delivery and warehousing provider pair, restricted to the requested delivery provider type: `SHIPPING` by default, as the schema declares, or every type with an explicit `deliveryProviderType: null`. Clients that relied on the default also returning pickup providers need to pass `PICKUP` or `null`. `TokenizedProduct.simulatedStocks`, which has no type argument, keeps covering every delivery provider.
- **Order mails show the shipping address as delivery address** (`@unchainedshop/platform`): the default order confirmation, order rejection and delivery forwarding templates read the delivery address from `context.deliveryAddress`, a key nothing writes (`updateCartDeliveryShipping` stores `context.address`), so they always printed the billing address. That includes the `DELIVERY` mail with which `shop.unchained.delivery.send-message` forwards shipping orders to the fulfilment address. `getOrderSummaryData` now reads `context.address` and keeps `context.deliveryAddress` as a fallback.
- **A provider whose plugin is not registered no longer breaks every cart** (`@unchainedshop/core`): the supported-provider lookups asked the delivery, payment and warehousing directors about every provider, and they throw when no adapter is registered for a provider's `adapterKey`. A single stale provider (plugin removed or renamed, or provider created before its plugin was deployed) made `createCart`, `addCartProduct` and every other cart recalculation fail with `Unexpected error.`, and broke `Order.supportedDeliveryProviders` and `Order.supportedPaymentProviders`. Such providers now count as inactive and are logged with a warning; operations that address that one provider still fail with the adapter error.
- **Subscriptions no longer multiply with every generated order** (`@unchainedshop/core-orders`): `modules.orders.create` dropped `originEnrollmentId`, so the orders that the `ENROLLMENT_ORDER_GENERATOR` worker places for an enrollment lost the link to it, and checking them out created a further enrollment for the plan product. Every billing period doubled the customer's active enrollments and with them the generated orders. Generated orders now keep `originEnrollmentId`. Enrollments created by this bug are not removed automatically: their `orderIdForFirstPeriod` is an order that is also listed in the `periods` of another enrollment.
- **Filtered product searches keep their order again** (`@unchainedshop/core`): once the searched products outnumbered the products of a selected filter option, `productFacetedSearch` returned them in the filter's order, losing search relevance and assortment `sortKey` order (regression since v3.0).
- Autoscheduled work is no longer queued with a `null` input (`@unchainedshop/core-worker`): `ensureOneWork` serialized an undefined input as `null`, which a `= {}` default parameter does not guard, so autoscheduled adapters that destructure their input (`GC_GUESTS`, `INVALIDATE_CARTS`) failed on every run; the dispatch boundary also settles legacy null inputs once.
- Imported draft products are stored the way every selector reads them (`@unchainedshop/core`): the bulk importer persisted `status: "DRAFT"` verbatim while selectors and publish flows represent a draft as `status: null` — imported drafts were invisible to draft queries and could not be published.
- Failed MCP tool calls now set the protocol's `isError` flag (`@unchainedshop/api`) instead of hiding the failure inside text content.
- Tokens GraphQL resolver fixed to remove N+1 query pattern.
- User role changes and deletion now prevent removing the sole active administrator (`@unchainedshop/core-users`). GraphQL reports a typed `LastAdminError`, and Admin UI explains that another active user must be promoted before the sole administrator can be removed or demoted.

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
