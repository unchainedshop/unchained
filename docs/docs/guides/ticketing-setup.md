---
sidebar_position: 10
title: Event Ticketing Setup
sidebar_label: Event Ticketing
description: Sell event tickets, redeem them at the gate and deliver them as PDF, Apple Wallet and Google Wallet passes with @unchainedshop/ticketing
---

# Event Ticketing Setup

`@unchainedshop/ticketing` turns tokenized products into event tickets:

- **Selling.** A ticket issuer (a warehousing adapter) issues one ticket per seat when an order is confirmed, and an order position validator keeps sales within the event's supply and sale rules.
- **At the gate.** Staff sign in with their own account, look tickets up and redeem them, in the Admin UI (**Ticketing → Gate Control**) or through GraphQL.
- **Managing events.** Event details, cancelling tickets or whole events with cancellation e-mails and optional reimbursement codes.
- **Delivering tickets.** Routes for the tickets PDF, Apple Wallet and Google Wallet, magic-key links that open an order without a session, and helpers for e-mail attachments.

The package draws nothing itself: the PDF and the wallet passes come from renderer functions you write. [Ticket Renderers](./ticketing-renderers) builds all three step by step.

## Installation

```bash
npm install @unchainedshop/ticketing
```

The Admin UI plugin needs `@unchainedshop/admin-ui` (an optional peer). The HTTP routes are served by `connect()` of `@unchainedshop/api/express` or `@unchainedshop/api/fastify`; nothing framework-specific is imported from the ticketing package.

| Variable | Default | Description |
|----------|---------|-------------|
| `UNCHAINED_SECRET` | - | **Required.** Derives the magic keys of orders; the engine does not start without it (`TICKETING_SECRET_MISSING`). Changing it revokes all magic-key links. |
| `ROOT_URL` | `http://localhost:4010` | Public URL of the engine, used for ticket and wallet links |
| `UNCHAINED_PDF_PRINT_HANDLER_PATH` | `/rest/print_tickets` | Tickets PDF route |
| `GOOGLE_WALLET_WEBSERVICE_PATH` | `/rest/google-wallet` | Google Wallet route |
| `APPLE_WALLET_WEBSERVICE_PATH` | `/rest/apple-wallet` | Apple Wallet download and PassKit web service; issued passes keep this URL |
| `PASS_CERTIFICATE_PATH`, `PASS_CERTIFICATE_SECRET` | - | PEM with the Apple pass certificate and key, and its passphrase, for push updates (see [Ticket Renderers](./ticketing-renderers#certificates)) |
| `DISCOUNT_CODE_SECRET` | - | 32 bytes as hex (`openssl rand -hex 32`) to sign reimbursement codes; see [Cancellations](#cancellations-and-reimbursement-codes) |
| `EMAIL_FROM`, `EMAIL_WEBSITE_NAME`, `EMAIL_WEBSITE_URL` | - | Used by the cancellation e-mails, read when a message is built |

The route paths are read when `createTicketingPlugin()` is called, so load your environment before.

## Setup

Mirrors [`examples/ticketing/boot.ts`](https://github.com/unchainedshop/unchained/tree/master/examples/ticketing):

```ts
import Fastify from 'fastify';
import { startPlatform } from '@unchainedshop/platform';
import { registerBasePlugins } from '@unchainedshop/plugins/presets/base';
import { pluginRegistry } from '@unchainedshop/core';
import { connect, unchainedLogger } from '@unchainedshop/api/fastify';
import {
  createTicketingPlugin,
  validateTicketOrderPosition,
  withTicketing,
} from '@unchainedshop/ticketing';
import { createTicketWarehousingPlugin } from '@unchainedshop/ticketing/warehousing/ticket';
import { BoxOfficePlugin } from '@unchainedshop/ticketing/payment/box-office';
import { ticketingAdminPlugin } from '@unchainedshop/ticketing/admin-plugin';

const fastify = Fastify({ loggerInstance: unchainedLogger('fastify'), trustProxy: true });

registerBasePlugins();

// Passes module, PDF and wallet routes, magic keys, cancellation e-mails
pluginRegistry.register(
  createTicketingPlugin({
    renderOrderPDF, // your renderers, see Ticket Renderers; routes answer 404 without them
    createAppleWalletPass,
    createGoogleWalletPass,
  }),
);

// The ticket issuer; tickets carry the attendee names of the order position configuration `attendees`
pluginRegistry.register(createTicketWarehousingPlugin());

// Door sales in the Admin UI, paid at the counter (optional)
pluginRegistry.register(BoxOfficePlugin);

const platform = await startPlatform(
  // GraphQL schema, services, actions and the `ticketing` role
  withTicketing({
    options: { orders: { validateOrderPosition: validateTicketOrderPosition } },
  }),
);

// Mounts the plugin routes, including the ticketing routes, before the Admin UI
await connect(fastify, platform, {
  adminUI: { plugins: [ticketingAdminPlugin()] },
});

await fastify.listen({ host: '::', port: 4010 });
```

With Express, use `connect(app, platform, …)` from `@unchainedshop/api/express`; the rest is identical.

What each piece does:

| Piece | From | Does |
|-------|------|------|
| `createTicketingPlugin(options)` | `@unchainedshop/ticketing` | Adds the `passes` module (magic keys, ticket serials and counts, the cached ticket PDFs and wallet passes, reimbursement codes), the [routes](#rest-routes), the magic-key permission rules, the `EVENT_CANCELLED` / `TICKET_CANCELLED` e-mail templates (only if you did not register your own) and the `REFRESH_WALLET_PASSES` worker, which updates the saved passes of redeemed, cancelled and given-away tickets and, with a wallet renderer, runs every 10 minutes. Options: `renderOrderPDF`, `createAppleWalletPass`, `createGoogleWalletPass`, `rendererVersion` (see [Ticket Renderers](./ticketing-renderers#the-renderer-contracts)), `discountCode`, `salesReport` (see [Sales report](#sales-report)). Also registers the `TICKET_SALES_REPORT` worker and e-mail template. |
| `TicketWarehousingPlugin` / `createTicketWarehousingPlugin({ ticketMeta, prepareTransfer })` | `@unchainedshop/ticketing/warehousing/ticket` | The ticket issuer (adapter key `shop.unchained.warehousing.ticket`), see [below](#the-ticket-issuer). |
| `BoxOfficePlugin` | `@unchainedshop/ticketing/payment/box-office` | The box office payment provider (adapter key `shop.unchained.payment.box-office`) for door sales, see [Box office](#box-office). |
| `withTicketing(platformOptions, { canAccessEvent })` | `@unchainedshop/ticketing` | Merges the ticketing GraphQL type definitions, resolvers, services, the actions `scanTicket`, `gateControl`, `cancelTicket`, `sellAtBoxOffice`, `viewTicketSalesReport`, `viewTicketProductions`, `updateTicketPerformance`, `publishTicketProduction`, `unpublishTicketProduction` and the `ticketing` role into your `startPlatform` options, and wraps `options.payment.filterSupportedProviders` so only box office staff get the box office provider. Your own entries win. `canAccessEvent` sets an [organizer scope](#organizer-scope). |
| `validateTicketOrderPosition` / `createTicketOrderPositionValidator({ getSaleRules })` | `@unchainedshop/ticketing` | Keeps ticket sales within the supply and your sale rules, see [Selling tickets](#selling-tickets). |
| `ticketingAdminPlugin()` | `@unchainedshop/ticketing/admin-plugin` | Adds the **Ticketing** menu (Events, Gate Control, Box Office, Sales Report) and the tickets of an order on its page to the Admin UI. Your own plugins join the menu with `navigation: ticketingNavigation`, see [Admin UI pages of your own](#admin-ui-pages-of-your-own). |

Register the plugins before `startPlatform`. Do not also pass `modules: ticketingModules`: the plugin already provides the `passes` module.

## The ticket issuer

Tickets are issued by a warehousing provider of type `VIRTUAL` with the adapter key `shop.unchained.warehousing.ticket`. The first supported `VIRTUAL` provider issues the tickets of an event, and each ticket asks the provider that issued it whether it can be redeemed. Next to an ETH minter, route the events to the ticket issuer with [`filterSupportedProviders`](../platform-configuration/modules/warehousing.md#routing-tokenized-products).

Create it in the Admin UI (**System settings → Warehousing provider**), with the `createWarehousingProvider` mutation, or in your seed:

```ts
import { WarehousingProviderType } from '@unchainedshop/core-warehousing';
import { TICKET_WAREHOUSING_ADAPTER_KEY } from '@unchainedshop/ticketing/warehousing/ticket';

await modules.warehousing.create({
  adapterKey: TICKET_WAREHOUSING_ADAPTER_KEY,
  type: WarehousingProviderType.VIRTUAL,
  // A seed has to set the configuration itself; only the mutation and the Admin UI apply the defaults.
  configuration: [
    { key: 'entryOpensMinutesBefore', value: '120' },
    { key: 'entryClosesMinutesAfter', value: '60' },
    { key: 'serialOffset', value: '0' },
  ],
});
```

| Configuration | Default | Meaning |
|---------------|---------|---------|
| `entryOpensMinutesBefore` | `120` | Tickets can be redeemed from this many minutes before the event start. Empty: no limit. |
| `entryClosesMinutesAfter` | `60` | …until this many minutes after it. Empty: no limit. Events without a start can always be redeemed. |
| `serialOffset` | `0` | Serial numbers of an event start after this number. Only applies to events that have no numbered tickets yet; `-1` starts at 0. |

What the issuer does:

- **One ticket per seat.** An order position of 3 tickets becomes 3 tokens with quantity 1, each with its own serial number. Serials come from an atomic counter per event: they are unique and increasing even with concurrent checkouts, but not necessarily without gaps. The counter continues after the highest serial an event already has.
- **Ticket metadata.** `token.meta` holds the `orderId` and whatever your `ticketMeta` hook returns. `ticketMeta({ order, orderPosition, product, index }, { modules })` runs once per seat (`index` counts from 0). Return `{ attendeeName }` to show gate staff a name (`Token.attendeeName`); where the name comes from is up to you (the order context, a form of your storefront, …). Without a hook the issuer stores the names of the order position configuration `attendees`, one per seat separated by commas (`"Ada Lovelace, , Alan Turing"` leaves the second seat without a name); the Box Office writes them there. `readAttendeeName({ orderPosition, index })` from `@unchainedshop/ticketing/warehousing/ticket` reads that value in a hook of your own. The keys `orderId`, `cancelled`, `cancelledDate`, `exchangedTo` and `exchangedFrom` are reserved, and a hook that throws is logged and the ticket is issued without its data. Ticket metadata is never part of the public ERC metadata.
- **Giving tickets away.** Holders with a session call `transferToken(tokenId, userId)`; the access key of a QR code is not enough. Your `prepareTransfer({ token, product, toUserId }, { modules })` hook returns the `token.meta` fields to change, for example `{ attendeeName: null }`, `{}` for none, or `null` to refuse. Without a hook, and for redeemed, cancelled, wallet-held and exporting tickets, transfers are refused. The recipient downloads a new pass, and the order stays with the buyer.
- **Stock** and `TicketEvent.available` are `supply` minus the sold and reserved tickets, `null` without a supply; `available` is `0` for cancelled events.
- **Redeemable** are tickets that are neither redeemed nor cancelled, of an event that is not cancelled, within the entry window.
- **Public metadata** (`/erc-metadata/...`, `Token.ercMetadata`): name, description, image and the product's `tokenization.ercMetadataProperties` (not the event details).

## Events

An event is a product of type `TOKENIZED_PRODUCT`. `tokenization.supply` caps the tickets sold (`0` sold out, `-1` or unset no cap); off-chain tickets need no `contractAddress` or `tokenId`. The event facts live in `product.meta`, next to the cancellation flag (`meta.cancelled`):

| Key in `product.meta` | Field on `TokenizedProduct.event` |
|---|---|
| `slot` (`START`), a date | `startsAt` |
| `location` | `location` |
| `durationMinutes` | `durationMinutes`, `endsAt` (start + duration) |
| `doorsOpenMinutesBefore` | `doorsOpenMinutesBefore`, `doorsOpenAt` (start − minutes) |
| `category` | `category`; `categoryTitle(forceLocale)` is its name: the text of the production's category option, else `category` |
| `cancelled`, `cancelledDate` (set by `cancelEvent`) | `isCanceled`, `cancelledDate` |

`TokenizedProduct.event` (type `TicketEvent`) holds every ticketing value of an event; the supply and the tickets come from the product itself (`contractConfiguration`, `tokens`, `tokensCount`). `product.meta` is not part of the GraphQL `Product` type or of the public ERC metadata; read the details through `event` or `getTicketEventDetails(product)`.

Set them in the Admin UI (**Ticketing → Events**, event editor), in a [bulk import](./bulk-import) (`specification.meta`), or with `updateTicketEvent`, which changes only the details you pass (`null` clears one):

```graphql schema=page
mutation MoveEvent {
  updateTicketEvent(
    productId: "event-1"
    event: { startsAt: "2026-10-01T18:00:00Z", location: "Main Hall", doorsOpenMinutesBefore: 30 }
  ) {
    _id
    ... on TokenizedProduct {
      event {
        startsAt
        doorsOpenAt
        location
      }
    }
  }
}
```

`updateTicketEvent` requires `manageProducts`.

:::caution CMS and ETL syncs
A bulk import that sends `specification.meta` replaces `product.meta` as a whole: event details set with `updateTicketEvent` or the event editor are lost on the next sync, and the cancellation of a [cancelled event](#cancellations-and-reimbursement-codes) is cleared. Either let the sync own the event details and carry `cancelled` / `cancelledDate` over, or leave `meta` out of the sync.
:::

## Productions

A production is a play, concert series or course with several dates, and optionally several ticket categories per date. It is a `CONFIGURABLE_PRODUCT` tagged `ticket-production` whose variants are the dates: one `TOKENIZED_PRODUCT` per start (variation `slot`, the start as ISO string) and ticket category (variation `category`, the category code). Every date is a ticket event of its own, with supply, price, tickets, gate and cancellation; the production keeps what they share.

Create productions with **Ticketing → Events → Add production**: name, subtitle, location and tags like a new product. Each production has tabs for its dates, ticket categories, event details, sale rules, texts and media. Most production mutations require `manageProducts`. Changing a performance, publishing and unpublishing each require their own action. Admins have all four actions; grant them to the roles that manage productions. `manageProducts` alone does not grant them.

The Events page, `ticketProductions` and `ticketProductionsCount` require `viewTicketProductions`. For date editors, grant `updateTicketPerformance`. The rule receives the production ID and the full performance input. Return true when `context === null` to advertise the control in the Admin UI.

| Mutation | What it does |
|---|---|
| `createTicketProduction(production)` | Creates a draft production with texts, tags, details, sale rules, categories and dates |
| `updateTicketProduction(productionId, production)` | Changes texts, tags, details and sale rules |
| `publishTicketProduction` / `unpublishTicketProduction` | Publishes or unpublishes the production with all dates; unpublishing fails with `InvalidTicketProductionError` while a date to come has valid tickets |
| `addTicketPerformance` / `updateTicketPerformance` / `removeTicketPerformance` | Adds a date, changes (reschedules) one, removes one without tickets |
| `cancelTicketPerformance(productionId, startsAt, generateDiscount)` | Cancels the tickets of a date in all categories, with one code and one `EVENT_CANCELLED` mail per order (requires `cancelTicket`) |
| `addTicketCategory` / `updateTicketCategory` / `removeTicketCategory` | Manages the categories and their defaults for new dates |
| `removeTicketProduction` | Removes a production without tickets with its dates |
| `prepareTicketProductionMediaUpload` / `reorderTicketProductionMedia` / `removeTicketProductionMedia` | Adds (with `confirmMediaUpload`), orders and removes the images of the production and its dates |
| `syncTicketProduction` | Takes texts, tags, details, status and images over to all dates again |

```graphql schema=page
mutation CreateHamlet {
  createTicketProduction(
    production: {
      texts: [{ locale: "de", title: "Hamlet", slug: "hamlet" }]
      tags: ["organizer-a"]
      location: "Grosse Bühne"
      durationMinutes: 150
      saleRules: { salesStart: { at: "2026-09-01T08:00:00Z" }, maxPerOrder: 6 }
      categories: [
        { code: "adult", texts: [{ locale: "de", title: "Erwachsene" }], capacity: 100, pricing: [{ amount: 4500, isTaxable: true, currencyCode: "CHF", countryCode: "CH" }] }
        { code: "reduced", texts: [{ locale: "de", title: "Ermässigt" }], capacity: 20, pricing: [{ amount: 2500, isTaxable: true, currencyCode: "CHF", countryCode: "CH" }] }
      ]
      performances: [
        { startsAt: "2026-11-01T19:00:00Z" }
        { startsAt: "2026-11-02T19:00:00Z", tickets: [{ category: "adult", supply: 50 }] }
      ]
    }
  ) {
    _id
    ... on ConfigurableProduct {
      ticketProduction {
        categories {
          code
          capacity
        }
      }
      assignments(includeInactive: true) {
        product {
          _id
          ... on TokenizedProduct {
            event {
              startsAt
              category
              saleRules {
                maxPerOrder
              }
            }
          }
        }
      }
    }
  }
}
```

What the dates take over from their production:

- **Texts** (title, subtitle, description in every language; the slug of a date ends with its start and category), **tags** (without `ticket-production`, so tag-based organizer scopes keep working) and the **status**.
- **Images**: images added to the production are shared with every date (the same file). Add, order and remove them with the production media mutations; removing an image of a date in the core media tab deletes the shared file.
- **Details** (`location`, `durationMinutes`, `doorsOpenMinutesBefore`) are copied into each date unless the date sets its own (`TicketEvent.overridden`); clearing a date's detail takes the production value back.
- **Sale rules** are not copied: a date's unset rules come from the production when a ticket is sold.
- **Categories** (`ticketProduction.categories`) hold the capacity and price of a new date; `updateTicketCategory(applyToPerformances: true)` also sets them in every date. A date's supply and price can differ per category. Prices are lists per country, currency and quantity tier (`minQuantity`), replaced as a whole like product prices. In the admin plugin a category edits the prices of new dates in every currency, and each date or event has a Prices tab, the product commerce form.

The start and category of a date only change through the production: `updateTicketEvent` refuses `startsAt` and `category` of a date with `TicketPerformanceManagedError`. Rescheduling a date with sold tickets keeps the tickets valid (they belong to the product); the supply can never go below the tickets that are sold or reserved (`TicketSupplyBelowSoldError`), and dates or categories with tickets can only be cancelled, not removed. Seats reserved in carts count as well, also when the core token tab, MCP `updateProduct` or the bulk importer set the supply (`ProductSupplyBelowReservedError`). `ticketEvents(productionId)` lists the dates of a production, `ticketEvents(standalone: true)` the events that are not a date of a production, and `ticketProductions` the productions.

:::caution Core product mutations
The ticketing mutations change a production and its dates, the core product mutations only the product they name; the production editor of the admin plugin saves with the ticketing ones. Texts, tags and images of a production changed in the core product tabs, through MCP, the API or the bulk import reach the dates with `syncTicketProduction` ("Update all dates" in the production editor). Do not remove a production through the core product list: its dates would stay on sale as single events; use `removeTicketProduction`.
:::

## Selling tickets

`validateTicketOrderPosition` runs whenever a ticket is added to a cart, its quantity changes and at checkout. After the core check (the product is active), for tokenized products it:

1. refuses tickets of a cancelled event (`TicketEventCancelledError`),
2. always allows reducing a quantity,
3. applies the sale rules.

Core then reserves the tickets in the cart within `tokenization.supply`, or answers `ProductSoldOutError` with `available`. A cart keeps its seats for `reservationExpiresInMinutes` (10), signing the payment extends them to `paymentReservationExpiresInMinutes` (30), and once the order is placed they stay its own until it is confirmed (sold) or rejected. A payment that completes after the seats went elsewhere fails the checkout; Stripe and Datatrans then cancel or refund it, see [Stripe](../plugins/payment/stripe.md) and [Datatrans](../plugins/payment/datatrans.md). So with 50 seats and 1000 buyers, the 50 carts that got a seat can check out, and seats of abandoned carts go back on sale. Cancelled tickets free their seats. See [token reservations](../platform-configuration/modules/warehousing.md#token-reservations).

For protected inventory, pass `options.warehousing.getProtectedQuantity({ productId, orderId })` to `startPlatform`. Return the non-negative integer quantity withheld from that order. Public availability and exchanges omit the order identity. Shops without a hook withhold zero seats.

`salesStart` and `salesEnd` are each a date (`{ at }`) or minutes before the start of the date (`{ minutesBeforeStart }`, negative after it), so a production can open its presale 30 days before every date (`salesStart: { minutesBeforeStart: 43200 }`), close it a week before (`salesEnd: { minutesBeforeStart: 10080 }`) or sell until 30 minutes after the start (`salesEnd: { minutesBeforeStart: -30 }`). Relative times follow a rescheduled date. `TicketEvent.salesStartsAt` and `salesEndsAt` resolve them for a date; the dates tab of the Admin UI shows them.

The built-in sale rules are stored in `meta.saleRules` of the ticket. A date of a [production](#productions) inherits the rules it does not set from the production. Set them in the Admin UI, with `updateTicketEvent(event: { saleRules })` or `updateTicketProduction`. `TicketEvent.saleRules` and the resolved dates show these built-in rules. `TicketEvent.ownSaleRules` shows the rules set on the ticket itself.

Pass `getSaleRules` to customize validation per order. You can start with `getDefaultTicketSaleRules` and override individual rules. Return a fixed date or `{ minutesBeforeStart }` for a sale time, or set `getSaleRules: null` to disable sale-rule validation.

```ts
import { createTicketOrderPositionValidator, getDefaultTicketSaleRules } from '@unchainedshop/ticketing';

const validateOrderPosition = createTicketOrderPositionValidator({
  getSaleRules: async (input) => {
    const rules = await getDefaultTicketSaleRules(input);
    // e.g. never more than 10 tickets of a category per order, whatever is stored
    return { ...rules, maxPerOrder: Math.min(rules.maxPerOrder ?? 10, 10) };
  },
});

await startPlatform(withTicketing({ options: { orders: { validateOrderPosition } } }));
```

| Rule | Error (`extensions.code`) |
|------|---------------------------|
| `onSale: false`, or a date that cannot be parsed | `TicketNotOnSaleError` |
| before `salesStart` | `TicketSaleNotStartedError` (`salesStart`) |
| from `salesEnd` on, except for users with `sellAtBoxOffice` (the box office sells at the door) | `TicketSaleEndedError` (`salesEnd`) |
| more than `maxPerOrder` tickets of one category of a date in the order | `TicketOrderLimitExceededError` (`maxPerOrder`) |

Cart mutations return these codes in `extensions.code`; `checkoutCart` fails with `OrderCheckoutError` and the code in `extensions.detailCode`. At checkout the second argument of `getSaleRules` only holds `modules`: look users up through `order.userId`. Checkouts and confirmations of the same event take turns until the tickets are issued, so they count each other's tickets; a checkout that waits more than 2 seconds for the event answers `OrderLockedError`.

## Gate staff

Gate staff get their own user account with the `ticketing` role (it grants `scanTicket`), or a custom role with `scanTicket`. There are no pass codes, gate cookies or shared gate logins. They then see **Ticketing → Gate Control** in the Admin UI: pick an event of the day, scan QR codes with the device camera or type a code, and redeem valid tickets. The attendee list below the scanner redeems as well, exports the list as CSV and, for staff with `cancelTicket`, cancels tickets. Existing QR codes of the ticket PDFs and wallet passes (`https://…/<tokenId>?hash=…`, `unchained-scanner://…`, `unchained://ticket/…`) are read as they are, so a scanner page in the storefront is not needed.

- **One gate, several events.** Tick several events, or use **Admit all … categories** for a performance sold as several products (category × time slot); the gate keeps them in its URL (`?event=a,b`). Tickets of other events show as wrong event, and `scanTicket` gets each ticket's own event, so the server refuses foreign tickets as well.
- **Only ticket QR codes from the camera.** The camera takes a code only when it holds a ticket id and its access key (`?hash=`), as [`buildTicketScanPayload`](./ticketing-renderers#one-qr-code-for-all-renderers) produces. Serials, names and order numbers can be typed, but they prove nothing about who holds the ticket: such matches are marked "found by search" and are never redeemed without a tap, even with the setting that redeems valid ticket QR codes right after scanning. A scanned QR code is redeemed with its access key, so the server refuses codes issued before the ticket changed hands ("Outdated ticket code").

| Operation | Requires | Description |
|-----------|----------|-------------|
| `ticketEvents`, `ticketEventsCount` | `gateControl` | Ticket events. Gate staff see active events, users with `manageProducts` also drafts. Filters: `queryString`, `tags`, `slotFrom` / `slotTo` (event start, inclusive), `onlyInvalidateable` (events with a ticket that can be redeemed now; combine it with a date range). |
| `ticketLookup(code, productId, limit)` | `gateControl`, for `productId` as well | A token id or a scanned QR code returns that ticket, and a QR code whose `hash` no longer matches it fails with `TicketAccessKeyInvalidError` like `scanTicket`; with `productId` also a serial number (`12` or `#12`), an order number or part of an attendee name. Includes redeemed and cancelled tickets, and tickets of other events for token ids and order numbers (compare `product._id`). |
| `ticketAttendees(productIds, queryString, limit, offset)` | `gateControl` for every event in `productIds` | Pages across these events in ticket ID order. Search by ticket ID, attendee name, buyer display name or serial. A leading `#` selects an exact serial. Each page returns `tickets` and `hasMore`. The page size defaults to 100 and is capped at 200. |
| `scanTicket(tokenId, productId, accessKey)` | `scanTicket` | Redeems a ticket. `productId` is the event this gate admits. `accessKey` is the `hash` of a scanned ticket QR code; when given it must match the ticket's current access key. Emits `TICKET_REDEEMED`. |
| `cancelTicket(tokenId, generateDiscount)` | `cancelTicket` | Cancels a ticket, see [Cancellations](#cancellations-and-reimbursement-codes). |
| `cancelEvent(productId, generateDiscount)` | `cancelTicket` | Cancels an event and all its tickets; returns the number of cancelled tokens. |
| `updateTicketEvent(productId, event)` | `manageProducts` | Changes event details. |

The gate station refreshes admission totals separately from the open attendee page. `TicketEvent.admissions` counts ticket records, issued units still active (including redeemed units), redeemed units and cancelled units. It requires `viewTokens` for that event, like `soldTickets`. CSV export reads all eligible pages. Staff with `scanTicket` can also redeem tickets.

`scanTicket` answers with the redeemed ticket or refuses with one of these codes, in this order:

| `extensions.code` | Extensions | When |
|-------------------|------------|------|
| `TokenNotFoundError` | | unknown ticket |
| `NoPermissionError` | | the event is outside the viewer's [organizer scope](#organizer-scope) |
| `TicketAccessKeyInvalidError` | `productId` | `accessKey` does not match: the QR code was issued before the ticket changed hands, or it is forged |
| `TicketWrongEventError` | `productId`, `expectedProductId` | the ticket is for another event than `productId` |
| `TicketCanceledError` | `scope` (`TICKET` or `EVENT`), `cancelledDate` | the ticket or its event was cancelled |
| `TicketAlreadyRedeemedError` | `invalidatedDate` | the ticket was redeemed before |
| `TicketNotRedeemableError` | `reason`, `startsAt`, `opensAt`, `closesAt` | `EVENT_INACTIVE`, `NOT_YET_OPEN`, `ENTRY_CLOSED` or `NOT_REDEEMABLE` |

Tickets expose their state to gate staff:

```graphql schema=page
query GateLookup {
  ticketLookup(code: "https://shop.example.com/tickets/5f0c1e2d3a4b5c6d7e8f9a0b?hash=abc", productId: "event-1") {
    _id
    tokenSerialNumber
    ticketStatus
    invalidatedDate
    cancelledDate
    attendeeName
    user {
      _id
      name
    }
    product {
      _id
    }
  }
}
```

- `ticketStatus` is `VALID`, `REDEEMED` or `CANCELLED` (cancelled wins: a cancelled ticket also carries an `invalidatedDate`).
- `exchangedTo` is the replacement of a ticket that `exchangeTickets` moved to another date; Gate Control shows such a ticket as "Ticket exchanged" with the new date.
- `attendeeName` is what the ticket issuer stored at checkout (your `ticketMeta` hook, or the order position configuration `attendees`), nothing else.
- `user` is the buyer. Gate staff see the public profile (name, avatar) and, through the `viewUserContactInfos` action of the `ticketing` role, the buyer's contact: `primaryEmail` and `lastContact { emailAddress telNumber }` (the e-mail and phone of the last checkout). The contact is only shown for holders of a ticket of an event the staff member may work with (organizer scope) that starts at most 24 hours ahead or started at most 12 hours ago (`GATE_CONTACT_HOURS_BEFORE_START`, `GATE_CONTACT_HOURS_AFTER_START`). Gate staff get no `viewUserPrivateInfos`, so other e-mail addresses, addresses and profile data stay hidden. Gate Control shows the contact next to the buyer and adds e-mail and phone columns to the CSV export; to hide it, give gate staff a custom role with `scanTicket` only.

**Login lifetime.** Sessions are JWTs that expire after `UNCHAINED_TOKEN_EXPIRY_SECONDS` (default `3600`, one hour) and are not renewed while in use. For gate shifts, raise it (for example `43200` for 12 hours) or let staff sign in again. It applies to every user of the built-in login mutations (a custom login resolver can pass a lifetime of its own with `context.login(user, { expiresIn })`), and a signed-in session can only be revoked early by logging the user out of all sessions, so weigh the longer lifetime against that.

**`scanTicket` versus `invalidateToken`.** The core `invalidateToken` mutation also marks a token as used, but it knows nothing about events: no organizer scope, no wrong-event check, no refusal reasons, no `TICKET_REDEEMED`. Use `scanTicket` at the gate. `invalidateToken` only requires `updateToken`, which the ticket's owner and whoever holds its access key (`x-token-accesskey`) or the order's magic key have: within the entry window they can mark their own ticket as used, and it then shows as `REDEEMED` like a scanned one.

### Organizer scope

When several organizers share one shop, limit their staff to their own events:

```ts
const platform = await startPlatform(
  withTicketing(platformOptions, {
    // Only asked for users with ticketing access who are not admins
    canAccessEvent: async (event, context) => event.meta?.organizerId === context.user?.meta?.organizerId,
  }),
);
```

The scope can only take access away. It is never asked for administrators, and users without ticketing access get nothing through it. It narrows `ticketEvents`, `ticketEventsCount`, `ticketLookup`, Gate Control and the event's ticket list (`viewTokens`), and the `ticketing` role grants `scanTicket` within it. Grant the actions that change events and productions with `inTicketEventScope` to keep a role within the scope; a role that grants them with `() => true` is not narrowed:

```ts
import { inTicketEventScope } from '@unchainedshop/ticketing';

const organizer = (role, actions) => {
  role.allow(actions.manageProducts, inTicketEventScope);
  role.allow(actions.cancelTicket, inTicketEventScope);
  role.allow(actions.viewTicketProductions, () => true);
  role.allow(actions.updateTicketPerformance, inTicketEventScope);
  role.allow(actions.publishTicketProduction, inTicketEventScope);
};
```

`inTicketEventScope` checks the ticket events and productions the arguments name (`productionId`, `productId`, `tokenId`, `tokenIds`), and a production with the tags it is created or retagged with, so staff cannot move a production out of their scope. Other products pass, and with `manageProducts` the core product mutations of a ticket event are narrowed as well. Grant `viewToken` and `updateToken` with it too, and `token(tokenId)`, `invalidateToken` and `exportToken` stay within the events of the scope. Do not grant `viewTokens` to a scoped role: `Query.tokens` names no event and lists every ticket, and the ticketing rules already show staff the tickets of their events.

Lists and lookups (`ticketEvents`, `ticketProductions`, `ticketLookup`, Gate Control) narrow every user who is not an administrator, while changes follow the grant: a role that grants an action with `() => true` changes events its users do not see in these lists. Let `canAccessEvent` return `true` for users who work across organizers.

If you define the `ticketing` role yourself, build it with `createTicketingRoles({ canAccessEvent })` and pass nothing to `withTicketing`; passing a scope next to a different project `ticketing` role throws `TICKETING_SCOPE_CONFLICT`. Scoped users' event lists are checked event by event instead of being paginated in the database, so give them a date range.

## Box office

With an organizer scope, the counter payment provider checks every distinct product in the cart. It is available for an empty staff cart and for carts containing only active tickets in that organizer’s scope. Both provider selection and charge evaluate the grant for the order owner with `{ orderId }`. A project role can grant `sellAtBoxOffice` with `createBoxOfficeSaleRule(canAccessEvent)` to use the same check.

Staff sell tickets at the door in **Ticketing → Box Office**: pick an upcoming performance, the number of tickets per category (with price and remaining tickets), optional attendee names per seat and optional buyer details (name, e-mail, phone), and sell. The page then lists the tickets with **Admit now** (redeems them like the gate) and, with a PDF renderer, a link to print them.

1. Register `BoxOfficePlugin` from `@unchainedshop/ticketing/payment/box-office`.
2. Create one payment provider with the adapter key `shop.unchained.payment.box-office` and type `GENERIC` (Admin UI → Payment providers, or `modules.payment.paymentProviders.create` in your seed).
3. Give door staff the `ticketing` role, which grants `sellAtBoxOffice`, or grant that action to a role of your own.

How it works:

- **The order is the staff member's own.** The page uses the regular cart mutations with the signed-in account: it empties that account's cart, adds the tickets (attendee names as the order position configuration `attendees`), sets the buyer contact and billing name (both cleared when not given, so a sale never keeps the buyer of the previous one) and checks out. Tickets belong to the staff account; the buyer e-mail gets the order confirmation of your delivery provider.
- **Paid at the counter.** The adapter marks the payment as paid at checkout. `withTicketing` wraps `options.payment.filterSupportedProviders`: users whose roles grant `sellAtBoxOffice` get the box office providers first (the default of their carts) and keep the other providers; everyone else never gets them. Your own filter then runs on that result, for example to leave the online providers out for staff. Because checkout does not filter providers again, the adapter itself refuses to charge an order whose user lacks `sellAtBoxOffice`.
- **Permissions, not role names.** Both checks run through the roles engine (`userHasPermission`) with the order's user, outside of a GraphQL request; allow rules of `sellAtBoxOffice` get `{ userId, user, modules }` as context. Administrators have every action, so their carts offer the box office too.
- **Sale rules apply, except the sale end.** Supply, `maxPerOrder`, the sale start and cancelled events are checked like any order (`ProductSoldOutError`, …). The online sale end does not stop the door: carts of users with `sellAtBoxOffice` keep selling after `salesEnd`.

## Sales report

**Ticketing → Sales Report** shows the ticket sales of a period (today, yesterday, this or last month, this year or custom days): totals per currency, tickets and ticket revenue per performance and category, orders and revenue per payment provider, and the orders, each with a CSV download. It requires the `viewTicketSalesReport` action, which only administrators have unless you grant it; the report is shop-wide and not narrowed by an [organizer scope](#organizer-scope).

```graphql schema=page
query SalesReport {
  ticketSalesReport(from: "2026-10-01T00:00:00Z", to: "2026-11-01T00:00:00Z") {
    totals {
      currencyCode
      orders
      tickets
      total
    }
    performances {
      title
      startsAt
      categoryTitle
      eventCancelled
      tickets
      cancelledTickets
      items
      discounts
    }
    paymentProviders {
      adapterKey
      label
      orders
      total
    }
  }
}
```

- Orders are the confirmed and fulfilled orders placed (`ordered`) from `from` on and before `to`. Tickets are the order positions of ticket events; other products count in the order totals only. Cancelled tickets stay sold: `cancelledTickets` counts them, `eventCancelled` marks a cancelled event. The reimbursement codes issued for them show up as discounts of the orders that spend them. `label` and `paymentProviderLabel` name the payment adapter.
- Amounts are gross, in the smallest unit of the currency (cents), and never summed across currencies. `discounts` are negative: on performances the discounts of the tickets themselves, on orders all order discounts.
- `buildTicketSalesReport(unchainedAPI, { from, to, locale })` and `buildSalesReportCsv(report, decimals)` (`decimals` maps currency codes to `Currency.decimals`) from `@unchainedshop/ticketing` build the same report and CSV files in your own code.

**By e-mail.** The `TICKET_SALES_REPORT` worker builds the report of a period (`{ from, to, recipients, locale }`, default yesterday) and, if it has orders, sends it with its three CSV files to the recipients (message template `TICKET_SALES_REPORT`; register your own to change the e-mail). To send the previous day's report every morning:

```ts
pluginRegistry.register(
  createTicketingPlugin({
    salesReport: { schedule: '0 6 * * *', recipients: ['office@example.com'] },
  }),
);
```

## Admin UI pages of your own

Admin UI plugins with the same navigation label share one submenu, so your own pages (vouchers, reports, …) join the **Ticketing** menu from your own bundle:

```ts
import { definePlugin } from '@unchainedshop/admin-ui/plugins';
import { ticketingAdminPlugin, ticketingNavigation } from '@unchainedshop/ticketing/admin-plugin';

await connect(fastify, platform, {
  adminUI: {
    plugins: [
      ticketingAdminPlugin(),
      definePlugin({
        name: 'my-shop',
        bundlePath: resolve(import.meta.dirname, '../admin-plugin/dist/index.js'),
        navigation: ticketingNavigation,
        slots: {
          entities: [
            {
              path: '/vouchers',
              label: 'Vouchers',
              icon: 'tag',
              sortOrder: 94,
              requiredRole: 'viewVouchers',
              components: { list: 'VoucherList', detail: 'VoucherDetail' },
            },
          ],
        },
      }),
    ],
  },
});
```

The entries are ordered by `sortOrder` within the menu (Events 90, Gate Control 92, Box Office 93, Sales Report 96). Each page loads from the bundle of the plugin that declares it; do not re-export the ticketing bundle.

## Cancellations and reimbursement codes

`cancelTicket(tokenId, generateDiscount)` and `cancelEvent(productId, generateDiscount)` require `cancelTicket` (administrators by default). They mark the tickets as cancelled (`Token.isCanceled`, `ticketStatus: CANCELLED`, `cancelledDate`), invalidate them, send `TICKET_CANCELLED` / `EVENT_CANCELLED` e-mails and emit the [events](#events-and-subscriptions) below. A cancelled event also gets `TokenizedProduct.event.isCanceled` and `cancelledDate` and can no longer be sold (the flag lives in `product.meta`, see the [caution on syncs](#events)). `cancelTicket` refuses a redeemed ticket with `TicketAlreadyRedeemedError`, also one a gate redeems while the cancellation runs, and `scanTicket` refuses a ticket cancelled while it is scanned, so a ticket is never admitted and reimbursed both.

**E-mail templates.** Register your own `EVENT_CANCELLED` and `TICKET_CANCELLED` templates with `MessagingDirector.registerTemplate()` to replace the built-in English ones; yours win in any registration order. They receive `{ productId | tokenId, orderId?, userId?, discountCode?, discountAmount? }`. Credits and mails follow the purchase: one per order, sent to the order contact (also for box-office sales and tickets exported to a wallet, which have no owner); only tickets without an order go to the owner's last contact.

**Reimbursement codes.** With `generateDiscount: true`, every affected order gets a code worth the catalog price of the cancelled tickets in the country and currency of the order; tickets without an order are priced in the country and currency of the request that cancels them. A code reads like `T07M6J-2605ME-GQJFFJ-40MH3E-8AWPKG-99SNVQ-E4M1` and counts only in that spelling, in capitals with its dashes; codes issued before keep working. To accept the codes at checkout, register `ReimbursementCodePlugin` from `@unchainedshop/ticketing/pricing/discount-reimbursement-code` and set `DISCOUNT_CODE_SECRET` to 32 random bytes as hex. A value in another format stops the engine at startup; without the variable, issuing a code fails before any ticket is cancelled. Codes from your own code generator keep working if you pass it as `createTicketingPlugin({ discountCode: { generate, verify } })`. A used-up code answers `OrderDiscountCodeUsageLimitExceededError` in `addCartDiscount` and as `detailCode` of the checkout.

**Exchanging tickets.** `exchangeTickets(tokenIds, productId)` moves tickets to the same category on another date of their production, for example when a family changes its booking. It requires `cancelTicket` within the organizer scope of both dates and checks everything first (valid tickets not exported to a wallet, an active target that is not cancelled, enough seats there), so all tickets move or none. Each ticket is cancelled with `meta.exchangedTo` and replaced on the target by one with the same owner, order position and project metadata (`meta.exchangedFrom` points back), with the seats of the target reserved first. A retry moves nothing twice, refuses tickets that already moved to another date and creates the replacements a failed run left out. Exchanges send no message and issue no credit; subscribe to `TICKET_EXCHANGED` to tell the buyer. Replacements fire `TOKEN_CREATED` and keep their purchase, so sales reports count them on the date they were bought; to rebook as a new order paid with a reimbursement code instead, keep using `cancelTicket` and a new checkout.

## Events and subscriptions

| Event | Payload | Emitted |
|-------|---------|---------|
| `TICKET_REDEEMED` | `{ token, redeemedBy }` | by `scanTicket` (not by the core `invalidateToken` mutation) |
| `TICKET_CANCELLED` | `{ token }` | for every cancelled ticket, also those of a cancelled event |
| `TICKET_EVENT_CANCELLED` | `{ productId, cancelledCount }` | after the tickets of a cancelled event |
| `TICKET_EXCHANGED` | `{ tokenId, newTokenId, fromProductId, toProductId }` | by `exchangeTickets`, after the `TICKET_CANCELLED` of the old ticket |

```ts
import { subscribe } from '@unchainedshop/events';
import { TicketingEventTypes, registerTicketingEvents } from '@unchainedshop/ticketing';

// The events are registered when the platform starts; register them yourself to subscribe earlier.
registerTicketingEvents();
subscribe(TicketingEventTypes.TICKET_REDEEMED, async ({ payload: { token, redeemedBy } }) => {
  // e.g. print a name badge
});
```

The core `TOKEN_INVALIDATED` event fires for redemptions and cancellations alike; a cancelled ticket already carries `meta.cancelled` when it fires. Listen to the ticketing events when you need to tell them apart.

## Delivering tickets

**Magic keys.** Every order has a key that opens it and its tickets without a session: as `x-magic-key` header on GraphQL requests, or as `otp` parameter of the tickets PDF link. It is derived from the order id and `UNCHAINED_SECRET` and does not expire. `Order.magicKey` returns it to the order's owner, administrators and requests that presented it; `Order.ticketsPdfUrl` is the PDF link with the key:

```graphql schema=page
query OrderTickets {
  order(orderId: "order-1") {
    _id
    magicKey
    ticketsPdfUrl
    receipt: ticketsPdfUrl(variant: "receipt")
    items {
      tokens(includeTransferred: true) {
        _id
        tokenSerialNumber
        ticketStatus
      }
    }
  }
}

query Ticket {
  token(tokenId: "ticket-1") {
    _id
    accessKey
  }
}
```

`ticketsPdfUrl` is `null` for carts and without a PDF renderer. `OrderItem.tokens` lists the tickets the buyer still holds, with `includeTransferred: true` also those given away. Read `accessKey`, the key of one ticket (the `hash` of the wallet links), where one ticket is shown: it changes when the ticket changes hands, and for a ticket the viewer no longer holds the query fails with `NoPermissionError`.

**Server-side helpers:**

| Helper | Returns |
|--------|---------|
| `buildTicketsPdfUrl(orderId, context, { variant, rootUrl })` | the tickets PDF link with the magic key, or `null` without a PDF renderer |
| `buildWalletPassUrls(token, context, { rootUrl })` | `{ appleWallet, googleWallet }` download links, only for registered renderers |
| `getTicketAttachments(orderId, context, { pdf, appleWalletPasses, rootUrl })` | e-mail attachments `{ filename, href }`: the tickets PDF and, with `appleWalletPasses: true`, one `.pkpass` per ticket the buyer still holds that is not cancelled |
| `getTicketsText(orderId, context, { locale })` | the tickets as e-mail text: per position the quantity, event title, category, date, location and the attendee names of the position configuration `attendees`, and the tickets PDF link when a PDF renderer is registered; `null` for an order without tickets |

**Order confirmation.** The built-in `ORDER_CONFIRMATION` e-mail lists the products of the order, not the dates of its tickets. To list the tickets above the order and attach them, register a template after `startPlatform` that extends the built-in one, as `examples/ticketing` does:

```ts
import { MessagingDirector, type TemplateResolver } from '@unchainedshop/core';
import { resolveOrderConfirmationTemplate } from '@unchainedshop/platform';
import { getTicketAttachments, getTicketsText } from '@unchainedshop/ticketing';

const confirmationWithTickets: TemplateResolver<{ orderId: string; locale: string }> = async (
  params,
  context,
) => {
  const messages = await resolveOrderConfirmationTemplate(params, context);
  const tickets = await getTicketsText(params.orderId, context, { locale: params.locale });
  const attachments = await getTicketAttachments(params.orderId, context, { appleWalletPasses: true });
  return messages.map((message) =>
    message.type === 'EMAIL'
      ? {
          ...message,
          input: {
            ...message.input,
            text: tickets ? `${tickets}\n${message.input.text}` : message.input.text,
            attachments: [...(message.input.attachments || []), ...attachments],
          },
        }
      : message,
  );
};
MessagingDirector.registerTemplate('ORDER_CONFIRMATION', confirmationWithTickets);
```

The e-mail worker downloads the attachments from `ROOT_URL` when it sends the message, so that URL must be reachable from the worker instances (pass `rootUrl` for an internal address).

## REST routes

Mounted by `connect()` before the Admin UI:

| Route | Parameters | Answers |
|-------|------------|---------|
| `GET /rest/print_tickets` | `orderId`, `otp` (magic key; not needed for the owner's session or admins), optional `variant` | the PDF; `403` without access, `404` without a PDF renderer or for an unknown order |
| `GET /rest/google-wallet/download/<tokenId>` | `hash` (the ticket's access key; not needed for the holder's session or admins) | `302` to the Google Wallet save link; `403` without access, `404` for an unknown ticket, without a renderer or when it returns `null` |
| `GET /rest/apple-wallet/download/<tokenId>.pkpass` | `hash` | the `.pkpass` file; `403` without access, `404` for an unknown ticket or without a renderer |
| `/rest/apple-wallet/v1/…` | Apple's PassKit web service | device registration and unregistration, updated serial numbers, latest pass, log |

The paths follow the [environment variables](#installation). Base paths change the URLs, not the route patterns.

## Custom GraphQL schema

`withTicketing` adds type definitions and resolvers. If you pass your own `schema` to `startPlatform` (for example a stitched schema), the GraphQL server ignores `typeDefs` and `resolvers`, and `withTicketing` logs a warning. Add them to your schema yourself, and build it after `startPlatform`, when `roles.actions` contains the ticketing actions: the `RoleAction` enum needs them, or `User.allowedActions` fails for staff.

```ts
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLSchema } from 'graphql';
import { roles } from '@unchainedshop/api';
import { buildDefaultTypeDefs } from '@unchainedshop/api/lib/schema/index.js';
import unchainedResolvers from '@unchainedshop/api/lib/resolvers/index.js';
import { ticketingResolvers, ticketingTypeDefs, withTicketing } from '@unchainedshop/ticketing';

let schema: GraphQLSchema;
const platform = await startPlatform(
  withTicketing({
    ...platformOptions,
    schema: () => schema, // resolved per request, built below
  }),
);

schema = makeExecutableSchema({
  typeDefs: [
    ...buildDefaultTypeDefs({ actions: Object.keys(roles.actions) }),
    ...ticketingTypeDefs,
    ...myTypeDefs,
  ],
  resolvers: [unchainedResolvers, ticketingResolvers, myResolvers],
});
```

Remove your own `cancelEvent`, `cancelTicket` and `isCanceled` definitions: `cancelEvent` returns `Int!` here, and resolvers listed later silently replace earlier ones.

The ticketing part of the schema, as added by `withTicketing()`:

```ts
// ticketingTypeDefs (excerpt, descriptions left out)
export default [
  /* GraphQL */ `
    extend type Query {
      ticketEvents(
        queryString: String
        limit: Int = 50
        offset: Int = 0
        includeDrafts: Boolean = true
        sort: [SortOptionInput!]
        onlyInvalidateable: Boolean = false
        slotFrom: DateTimeISO
        slotTo: DateTimeISO
        tags: [LowerCaseString!]
        productionId: ID
        standalone: Boolean
      ): [Product!]!
      ticketEventsCount(
        queryString: String
        includeDrafts: Boolean = true
        onlyInvalidateable: Boolean = false
        slotFrom: DateTimeISO
        slotTo: DateTimeISO
        tags: [LowerCaseString!]
        productionId: ID
        standalone: Boolean
      ): Int!
      ticketLookup(code: String!, productId: ID, limit: Int = 10): [Token!]!
      ticketAttendees(productIds: [ID!]!, queryString: String, limit: Int = 100, offset: Int = 0): TicketAttendeePage! @cacheControl(scope: PRIVATE, maxAge: 0)
      ticketSalesReport(from: DateTimeISO!, to: DateTimeISO!, forceLocale: Locale): TicketSalesReport!
      ticketProductions(
        queryString: String
        limit: Int = 50
        offset: Int = 0
        includeDrafts: Boolean = true
        sort: [SortOptionInput!]
        tags: [LowerCaseString!]
      ): [Product!]!
      ticketProductionsCount(queryString: String, includeDrafts: Boolean = true, tags: [LowerCaseString!]): Int!
    }

    extend type Mutation {
      scanTicket(tokenId: ID!, productId: ID, accessKey: String): Token!
      cancelTicket(tokenId: ID!, generateDiscount: Boolean): Token!
      exchangeTickets(tokenIds: [ID!]!, productId: ID!): [Token!]!
      cancelEvent(productId: ID!, generateDiscount: Boolean): Int!
      updateTicketEvent(productId: ID!, event: UpdateTicketEventInput!): Product!
      createTicketProduction(production: CreateTicketProductionInput!): Product!
      updateTicketProduction(productionId: ID!, production: UpdateTicketProductionInput!): Product!
      publishTicketProduction(productionId: ID!): Product!
      unpublishTicketProduction(productionId: ID!): Product!
      syncTicketProduction(productionId: ID!): Product!
      prepareTicketProductionMediaUpload(productionId: ID!, mediaName: String!): MediaUploadTicket!
      reorderTicketProductionMedia(productionId: ID!, sortKeys: [ReorderProductMediaInput!]!): [ProductMedia!]!
      removeTicketProductionMedia(productionId: ID!, productMediaId: ID!): ProductMedia!
      removeTicketProduction(productionId: ID!): Product!
      addTicketPerformance(productionId: ID!, performance: TicketPerformanceInput!): Product!
      updateTicketPerformance(
        productionId: ID!
        startsAt: DateTimeISO!
        performance: UpdateTicketPerformanceInput!
      ): Product!
      removeTicketPerformance(productionId: ID!, startsAt: DateTimeISO!): Product!
      cancelTicketPerformance(productionId: ID!, startsAt: DateTimeISO!, generateDiscount: Boolean): Int!
      addTicketCategory(productionId: ID!, category: TicketCategoryInput!): Product!
      updateTicketCategory(
        productionId: ID!
        code: String!
        category: UpdateTicketCategoryInput!
        applyToPerformances: Boolean = false
      ): Product!
      removeTicketCategory(productionId: ID!, code: String!): Product!
    }

    input UpdateTicketEventInput {
      startsAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      category: String
      saleRules: TicketSaleRulesInput
    }

    input TicketSaleRulesInput {
      onSale: Boolean
      salesStart: TicketSaleTimeInput
      salesEnd: TicketSaleTimeInput
      maxPerOrder: Int
    }

    input TicketSaleTimeInput @oneOf {
      at: DateTimeISO
      minutesBeforeStart: Int
    }

    input TicketPriceInput {
      amount: SafeInt!
      currencyCode: String!
      countryCode: String!
      isTaxable: Boolean!
      isNetPrice: Boolean! = false
      minQuantity: Int
    }

    input TicketCategoryTextInput {
      locale: Locale!
      title: String
    }

    input TicketCategoryInput {
      code: String!
      texts: [TicketCategoryTextInput!]
      capacity: Int
      pricing: [TicketPriceInput!]
    }

    input UpdateTicketCategoryInput {
      texts: [TicketCategoryTextInput!]
      capacity: Int
      pricing: [TicketPriceInput!]
    }

    input TicketPerformanceTicketInput {
      category: String
      supply: Int
      pricing: [TicketPriceInput!]
    }

    input TicketPerformanceInput {
      startsAt: DateTimeISO!
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
      tickets: [TicketPerformanceTicketInput!]
    }

    input UpdateTicketPerformanceInput {
      startsAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
      tickets: [TicketPerformanceTicketInput!]
    }

    input CreateTicketProductionInput {
      texts: [ProductTextInput!]!
      tags: [LowerCaseString!]
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
      categories: [TicketCategoryInput!]
      performances: [TicketPerformanceInput!]
    }

    input UpdateTicketProductionInput {
      texts: [ProductTextInput!]
      tags: [LowerCaseString!]
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
    }

    enum TicketStatus {
      VALID
      REDEEMED
      CANCELLED
    }

    type TicketEvent {
      startsAt: DateTimeISO
      endsAt: DateTimeISO
      doorsOpenAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      category: String
      categoryTitle(forceLocale: Locale): String
      isCanceled: Boolean!
      cancelledDate: DateTimeISO
      saleRules: TicketSaleRules!
      salesStartsAt: DateTimeISO
      salesEndsAt: DateTimeISO
      ownSaleRules: TicketSaleRules!
      overridden: [String!]!
      productionId: ID
      available: Int
      soldTickets: Int @cacheControl(scope: PRIVATE, maxAge: 0)
      admissions: TicketAdmissions @cacheControl(scope: PRIVATE, maxAge: 0)
    }

    type TicketAttendeePage {
      tickets: [Token!]!
      hasMore: Boolean!
    }

    type TicketAdmissions {
      tickets: Int!
      active: Int!
      redeemed: Int!
      cancelled: Int!
    }

    type TicketSaleRules {
      onSale: Boolean
      salesStart: TicketSaleTime
      salesEnd: TicketSaleTime
      maxPerOrder: Int
    }

    type TicketSaleTime {
      at: DateTimeISO
      minutesBeforeStart: Int
    }

    type TicketSalesReport {
      from: DateTimeISO!
      to: DateTimeISO!
      orders: [TicketSalesReportOrder!]!
      performances: [TicketSalesReportPerformance!]!
      paymentProviders: [TicketSalesReportPaymentProvider!]!
      totals: [TicketSalesReportTotal!]!
    }

    type TicketSalesReportOrder {
      orderId: ID!
      orderNumber: String
      ordered: DateTimeISO!
      emailAddress: String
      telNumber: String
      billingName: String
      paymentProviderId: ID
      paymentAdapterKey: String
      paymentProviderLabel: String
      currencyCode: String!
      tickets: Int!
      items: SafeInt!
      discounts: SafeInt!
      delivery: SafeInt!
      payment: SafeInt!
      total: SafeInt!
    }

    type TicketSalesReportPerformance {
      productId: ID!
      title: String
      startsAt: DateTimeISO
      categoryTitle: String
      eventCancelled: Boolean!
      currencyCode: String!
      tickets: Int!
      cancelledTickets: Int!
      items: SafeInt!
      discounts: SafeInt!
    }

    type TicketSalesReportPaymentProvider {
      paymentProviderId: ID
      adapterKey: String
      label: String
      currencyCode: String!
      orders: Int!
      tickets: Int!
      total: SafeInt!
    }

    type TicketSalesReportTotal {
      currencyCode: String!
      orders: Int!
      tickets: Int!
      items: SafeInt!
      discounts: SafeInt!
      total: SafeInt!
    }

    extend type TokenizedProduct {
      event: TicketEvent!
    }

    type TicketCategoryPrice {
      amount: SafeInt!
      currencyCode: String!
      countryCode: String!
      isTaxable: Boolean
      isNetPrice: Boolean
      minQuantity: Int
    }

    type TicketCategory {
      code: String!
      option: ProductVariationOption
      capacity: Int
      pricing: [TicketCategoryPrice!]!
    }

    type TicketProduction {
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRules!
      categories: [TicketCategory!]!
    }

    extend type ConfigurableProduct {
      ticketProduction: TicketProduction
    }

    extend type Token {
      isCanceled: Boolean
      cancelledDate: DateTimeISO
      ticketStatus: TicketStatus!
      attendeeName: String
      exchangedTo: Token
    }

    extend type Order {
      magicKey: String
      ticketsPdfUrl(variant: String): String
    }
  `,
];
```

## Example

The [ticketing example](https://github.com/unchainedshop/unchained/tree/master/examples/ticketing) seeds a demo event, the ticket issuer and a gate staff account (`gate@unchained.local`), and its integration tests buy tickets, redeem one at the gate and cancel another:

```bash
git clone https://github.com/unchainedshop/unchained.git
cd unchained/examples/ticketing
npm install
npm run dev
```

## Related

- [Ticket Renderers](./ticketing-renderers) - PDF, Apple Wallet and Google Wallet
- [Ticketing Package Source](https://github.com/unchainedshop/unchained/tree/master/packages/ticketing)
- [Warehousing Module](../platform-configuration/modules/warehousing) - Token management
- [Order Lifecycle](../concepts/order-lifecycle) - Order processing
- [Worker](../extend/worker) - Background job processing
