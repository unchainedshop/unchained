export default [
  /* GraphQL */ `
    extend type Query {
      """
      List ticket productions (configurable products tagged ticket-production) within the viewer's
      organizer scope. Requires viewTicketProductions.
      """
      ticketProductions(
        queryString: String
        limit: Int = 50
        offset: Int = 0
        includeDrafts: Boolean = true
        sort: [SortOptionInput!]
        tags: [LowerCaseString!]
      ): [Product!]!

      "Returns total number of ticket productions, with the filters of ticketProductions"
      ticketProductionsCount(
        queryString: String
        includeDrafts: Boolean = true
        tags: [LowerCaseString!]
      ): Int!

      """
      List ticket events (tokenized products). Product managers may include drafts;
      authenticated gate operators only see active events. An organizer scope narrows the list for
      everyone but administrators. slotFrom and slotTo filter by the event start (inclusive, events
      without a start are left out), tags keeps events carrying all given tags. onlyInvalidateable
      keeps events with a ticket that can be redeemed now; combine it with a slot range, it checks
      the tickets of every event in the range.
      """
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
        "Only the performances of this production"
        productionId: ID
        "true: only events that are not a performance of a production"
        standalone: Boolean
      ): [Product!]!

      """
      Returns total number of ticket events (tokenized products), with the filters of ticketEvents
      """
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

      """
      Resolve a scanned or typed ticket code: token id / QR payload, serial within productId, order number, or attendee name within productId.
      A token id or order number may return tickets of other events than productId; compare their product.
      Cancelled and redeemed tickets are included. A QR payload whose hash does not match its ticket
      fails with TicketAccessKeyInvalidError. Requires the gateControl action.
      """
      ticketLookup(code: String!, productId: ID, limit: Int = 10): [Token!]!

      "A page of the tickets of these events, searched by attendee, buyer display name, ticket ID or serial. Requires gateControl for every event."
      ticketAttendees(
        productIds: [ID!]!
        queryString: String
        limit: Int = 100
        offset: Int = 0
      ): TicketAttendeePage! @cacheControl(scope: PRIVATE, maxAge: 0)

      """
      The ticket sales of a period: confirmed and fulfilled orders placed from "from" (inclusive) to
      "to" (exclusive), with the tickets and revenue per performance and the totals per payment
      provider and currency. Shop-wide, not narrowed by an organizer scope. Requires
      viewTicketSalesReport.
      """
      ticketSalesReport(from: DateTimeISO!, to: DateTimeISO!, forceLocale: Locale): TicketSalesReport!
    }

    extend type Mutation {
      """
      Redeem an eligible ticket. Requires the scanTicket action. productId is the event this gate
      admits. accessKey is the hash of a scanned ticket QR code: when given, it must match the
      ticket's current access key, so outdated codes (the ticket changed hands) and forged codes
      are refused. Refusals carry extensions.code: TicketAccessKeyInvalidError,
      TicketWrongEventError, TicketCanceledError (scope TICKET or EVENT),
      TicketAlreadyRedeemedError (invalidatedDate) or TicketNotRedeemableError (reason
      EVENT_INACTIVE, NOT_YET_OPEN, ENTRY_CLOSED or NOT_REDEEMABLE). Emits TICKET_REDEEMED.
      """
      scanTicket(tokenId: ID!, productId: ID, accessKey: String): Token!

      """
      Cancel a ticket (token). Sets the cancelled flag on the token metadata.
      Requires the cancelTicket action. Optionally generates a discount code for reimbursement.
      """
      cancelTicket(tokenId: ID!, generateDiscount: Boolean): Token!

      """
      Move tickets to the same category on another date (productId) of their production: each ticket
      is cancelled and replaced by one on that date with the same order position, owner and metadata.
      All or none, and a retry does not move twice. No credit and no message (TICKET_EXCHANGED is emitted).
      Requires the cancelTicket action, within the organizer scope of both dates.
      """
      exchangeTickets(tokenIds: [ID!]!, productId: ID!): [Token!]!

      """
      Cancel all tickets for an event (tokenized product). Invalidates all non-cancelled tokens.
      Requires the cancelTicket action. Optionally generates discount codes for affected users.
      Returns the number of token records cancelled (a token may contain multiple ticket units).
      """
      cancelEvent(productId: ID!, generateDiscount: Boolean): Int!

      """
      Set the details of a ticket event (stored in the product meta). Omitted details stay, null
      clears one.
      Requires the manageProducts action.
      """
      updateTicketEvent(productId: ID!, event: UpdateTicketEventInput!): Product!

      """
      Create a ticket production: a draft CONFIGURABLE_PRODUCT tagged ticket-production with a
      TOKENIZED_PRODUCT per performance and ticket category. Requires manageProducts.
      """
      createTicketProduction(production: CreateTicketProductionInput!): Product!

      "Add a performance (one product per ticket category) to a production"
      addTicketPerformance(productionId: ID!, performance: TicketPerformanceInput!): Product!

      """
      Change the performance starting at startsAt: its start (reschedule), details and sale rules
      (null takes the production value back) and the supply and price per ticket category.
      Requires updateTicketPerformance.
      """
      updateTicketPerformance(
        productionId: ID!
        startsAt: DateTimeISO!
        performance: UpdateTicketPerformanceInput!
      ): Product!

      "Remove a performance without tickets from its production; cancel it otherwise"
      removeTicketPerformance(productionId: ID!, startsAt: DateTimeISO!): Product!

      "Publish a production with all its performances. Requires publishTicketProduction."
      publishTicketProduction(productionId: ID!): Product!

      "Take a production with all its performances back to draft, refused while a performance to come has valid tickets. Requires unpublishTicketProduction."
      unpublishTicketProduction(productionId: ID!): Product!

      """
      Change texts, tags, details and sale rules of a production. Texts (not the slugs), tags and the
      details a performance does not override are taken over by the performances.
      """
      updateTicketProduction(productionId: ID!, production: UpdateTicketProductionInput!): Product!

      """
      Take texts, tags, details, status and media of a production over to its performances again,
      e.g. after changes in the core product tabs or an import
      """
      syncTicketProduction(productionId: ID!): Product!

      """
      Prepare the upload of an image of a production; confirmMediaUpload adds it to the production
      and its performances
      """
      prepareTicketProductionMediaUpload(productionId: ID!, mediaName: String!): MediaUploadTicket!

      "Order the images of a production and of its performances"
      reorderTicketProductionMedia(
        productionId: ID!
        sortKeys: [ReorderProductMediaInput!]!
      ): [ProductMedia!]!

      "Remove an image of a production from the production, its performances and the file storage"
      removeTicketProductionMedia(productionId: ID!, productMediaId: ID!): ProductMedia!

      "Remove a production without tickets with its performances; cancel it otherwise"
      removeTicketProduction(productionId: ID!): Product!

      """
      Cancel the tickets of the performance starting at startsAt, in all categories, with one code
      and one message per order. Requires the cancelTicket action. Returns the number of cancelled
      ticket records.
      """
      cancelTicketPerformance(productionId: ID!, startsAt: DateTimeISO!, generateDiscount: Boolean): Int!

      """
      Add a ticket category. The first category takes over the performances that exist, every
      further one adds a product per performance.
      """
      addTicketCategory(productionId: ID!, category: TicketCategoryInput!): Product!

      """
      Change the name and the defaults of a category; applyToPerformances also sets the supply and
      price of the category in every performance
      """
      updateTicketCategory(
        productionId: ID!
        code: String!
        category: UpdateTicketCategoryInput!
        applyToPerformances: Boolean = false
      ): Product!

      "Remove a category without tickets; the last category cannot be removed"
      removeTicketCategory(productionId: ID!, code: String!): Product!
    }

    """
    Omitted rules stay, null clears one (a performance then inherits it from its production)
    """
    input TicketSaleRulesInput {
      onSale: Boolean
      salesStart: TicketSaleTimeInput
      salesEnd: TicketSaleTimeInput
      maxPerOrder: Int
    }

    "A moment of the sale: a date, or minutes before the start of the event (negative: after it)"
    input TicketSaleTimeInput @oneOf {
      at: DateTimeISO
      minutesBeforeStart: Int
    }

    input UpdateTicketEventInput {
      startsAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      category: String
      saleRules: TicketSaleRulesInput
    }

    enum TicketStatus {
      VALID
      REDEEMED
      CANCELLED
    }

    """
    The ticketing values of an event (tokenized product), stored in its product meta. Supply and
    tickets come from the product itself (contractConfiguration, tokens, tokensCount).
    """
    type TicketEvent {
      startsAt: DateTimeISO
      "startsAt + durationMinutes"
      endsAt: DateTimeISO
      "startsAt - doorsOpenMinutesBefore"
      doorsOpenAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      category: String
      "The name of the category in the language of the request: the option text of the production's category variation, else category"
      categoryTitle(forceLocale: Locale): String
      "Set by cancelEvent; the tickets are cancelled as well"
      isCanceled: Boolean!
      cancelledDate: DateTimeISO
      "The sale rules that apply: the rules of this product completed by those of its production"
      saleRules: TicketSaleRules!
      "When the sale opens under the sale rules that apply, null when not restricted"
      salesStartsAt: DateTimeISO
      "When the sale closes under the sale rules that apply, null when not restricted"
      salesEndsAt: DateTimeISO
      "The sale rules stored on this product"
      ownSaleRules: TicketSaleRules!
      "Details of a performance that are not taken over from its production"
      overridden: [String!]!
      "The production this event is a performance of; null for a standalone event"
      productionId: ID
      "Tickets neither sold nor reserved by a cart or a pending order: null without a capacity, 0 when sold out or cancelled"
      available: Int
      "Issued ticket units, including redeemed tickets and excluding cancellations. Requires viewTokens for this event."
      soldTickets: Int @cacheControl(scope: PRIVATE, maxAge: 0)
      "Admission totals of all tickets of this event. Requires viewTokens for this event."
      admissions: TicketAdmissions @cacheControl(scope: PRIVATE, maxAge: 0)
    }

    type TicketAttendeePage {
      tickets: [Token!]!
      hasMore: Boolean!
    }

    type TicketAdmissions {
      "Number of tickets, including cancelled tickets."
      tickets: Int!
      "Issued units that have not been cancelled, including redeemed units."
      active: Int!
      redeemed: Int!
      cancelled: Int!
    }

    "Amounts are gross in the smallest unit of currencyCode (e.g. cents); discounts are negative."
    type TicketSalesReport {
      from: DateTimeISO!
      to: DateTimeISO!
      orders: [TicketSalesReportOrder!]!
      performances: [TicketSalesReportPerformance!]!
      paymentProviders: [TicketSalesReportPaymentProvider!]!
      "One row per currency"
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
      "The label of the payment adapter, else its key"
      paymentProviderLabel: String
      currencyCode: String!
      tickets: Int!
      items: SafeInt!
      discounts: SafeInt!
      delivery: SafeInt!
      payment: SafeInt!
      total: SafeInt!
    }

    "The tickets of one performance and category in one currency"
    type TicketSalesReportPerformance {
      productId: ID!
      title: String
      startsAt: DateTimeISO
      categoryTitle: String
      eventCancelled: Boolean!
      currencyCode: String!
      tickets: Int!
      "Of the tickets, those cancelled since; exchanged tickets count on their new date"
      cancelledTickets: Int!
      "Ticket prices before discounts"
      items: SafeInt!
      "Discounts on the tickets; order discounts are in the order totals"
      discounts: SafeInt!
    }

    type TicketSalesReportPaymentProvider {
      paymentProviderId: ID
      adapterKey: String
      "The label of the payment adapter, else its key"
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

    "Unset rules do not restrict the sale"
    type TicketSaleRules {
      "false closes the sale"
      onSale: Boolean
      salesStart: TicketSaleTime
      salesEnd: TicketSaleTime
      "The most tickets of this product one order may contain"
      maxPerOrder: Int
    }

    "A date, or minutes before the start of the event (negative: after it)"
    type TicketSaleTime {
      at: DateTimeISO
      minutesBeforeStart: Int
    }

    input TicketPriceInput {
      "In the smallest unit of the currency"
      amount: SafeInt!
      currencyCode: String!
      countryCode: String!
      isTaxable: Boolean!
      isNetPrice: Boolean! = false
      "Lowest quantity of the price tier; none or 0 is the base price"
      minQuantity: Int
    }

    input TicketCategoryTextInput {
      locale: Locale!
      title: String
    }

    input TicketCategoryInput {
      "Lowercase letters, digits, - and _; the value of the category variation option"
      code: String!
      texts: [TicketCategoryTextInput!]
      "The supply of the category in a new performance: -1 for no limit, 0 sold out"
      capacity: Int
      "The price of the category in a new performance"
      pricing: [TicketPriceInput!]
    }

    "The tickets of one category in one performance, unset values come from the category"
    input TicketPerformanceTicketInput {
      "Omit for productions without categories"
      category: String
      "-1 for no limit, 0 sold out"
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
      "A new start reschedules the performance"
      startsAt: DateTimeISO
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
      tickets: [TicketPerformanceTicketInput!]
    }

    input UpdateTicketCategoryInput {
      texts: [TicketCategoryTextInput!]
      capacity: Int
      pricing: [TicketPriceInput!]
    }

    "Omitted values stay, null clears a detail or a sale rule"
    input UpdateTicketProductionInput {
      "Texts per locale; a slug changes the slug of the production only"
      texts: [ProductTextInput!]
      tags: [LowerCaseString!]
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      saleRules: TicketSaleRulesInput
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
      "The category variation option, its texts name the category"
      option: ProductVariationOption
      capacity: Int
      pricing: [TicketCategoryPrice!]!
    }

    """
    The ticketing values of a production. Its performances are the assignments of the configurable
    product, their supply, sales and prices are on the performance products.
    """
    type TicketProduction {
      location: String
      durationMinutes: Int
      doorsOpenMinutesBefore: Int
      "The sale rules of the performances unless they set their own"
      saleRules: TicketSaleRules!
      "In the order of the category variation options"
      categories: [TicketCategory!]!
    }

    extend type ConfigurableProduct {
      "null unless the product is a ticket production"
      ticketProduction: TicketProduction
    }

    extend type TokenizedProduct {
      event: TicketEvent!
    }

    extend type Token {
      isCanceled: Boolean
      cancelledDate: DateTimeISO
      "CANCELLED wins over REDEEMED: cancelling a ticket also sets invalidatedDate"
      ticketStatus: TicketStatus!
      "The attendee name stored with the ticket when it was issued (ticket issuer ticketMeta hook)"
      attendeeName: String
      "The ticket this one was exchanged for with exchangeTickets, which cancelled this one"
      exchangedTo: Token
    }

    extend type Order {
      """
      Order-bound key (x-magic-key header, otp param of the tickets PDF link) that opens the order
      and its tickets without a session; it never expires. Only for the order owner,
      administrators and requests that presented it; null otherwise and for carts.
      """
      magicKey: String @cacheControl(scope: PRIVATE, maxAge: 0)

      """
      Link to the tickets PDF, carrying the magic key. Null when magicKey is null or no PDF
      renderer is registered.
      """
      ticketsPdfUrl(variant: String): String @cacheControl(scope: PRIVATE, maxAge: 0)
    }
  `,
];
