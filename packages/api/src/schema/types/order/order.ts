export default [
  /* GraphQL */ `
    enum OrderStatus {
      """
      Open Order / Cart
      """
      OPEN

      """
      Order has been sent but confirmation awaiting
      """
      PENDING

      """
      Order has been rejected
      """
      REJECTED

      """
      Order has been confirmed
      """
      CONFIRMED

      """
      Order has been fulfilled completely (all positions in delivery)
      """
      FULFILLED
    }

    enum OrderPriceCategory {
      """
      Product Price Total
      """
      ITEMS

      """
      Payment Fees
      """
      PAYMENT

      """
      Delivery Fees
      """
      DELIVERY

      """
      Tax
      """
      TAXES

      """
      Discount
      """
      DISCOUNTS
    }

    """
    Just an order
    """
    type Order {
      _id: ID!
      billingAddress: Address
      confirmed: DateTimeISO
      rejected: DateTimeISO
      contact: Contact
      country: Country
      created: DateTimeISO
      currency: Currency
      delivery: OrderDelivery
      discounts: [OrderDiscount!]
      enrollment: Enrollment
      fulfilled: DateTimeISO
      items: [OrderItem!]
      ordered: DateTimeISO
      orderNumber: String
      payment: OrderPayment
      """
      When the first reservation of tokenized products in this cart expires; null without one or once the order is placed
      """
      reservedUntil: DateTimeISO
      status: OrderStatus
      supportedDeliveryProviders: [DeliveryProvider!]!
      supportedPaymentProviders: [PaymentProvider!]!
      total(category: OrderPriceCategory, useNetPrice: Boolean = false): Price
      updated: DateTimeISO
      user: User
    }
    type OrderStatisticsRecord {
      date: String!
      total: Price!
      count: Int!
    }
    type OrderStatistics {
      newCount: Int!
      checkoutCount: Int!
      rejectCount: Int!
      confirmCount: Int!
      fulfillCount: Int!
      confirmRecords: [OrderStatisticsRecord!]!
      checkoutRecords: [OrderStatisticsRecord!]!
      rejectRecords: [OrderStatisticsRecord!]!
      newRecords: [OrderStatisticsRecord!]!
      fulfilledRecords: [OrderStatisticsRecord!]!
    }
  `,
];
