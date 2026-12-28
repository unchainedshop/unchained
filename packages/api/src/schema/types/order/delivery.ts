export default [
  /* GraphQL */ `
    enum OrderDeliveryStatus {
      """
      Order is not delivered
      """
      OPEN

      """
      Delivery complete
      """
      DELIVERED

      """
      Delivery returned
      """
      RETURNED

      """
      The delivery provider failed to send the delivery, deliverOrder sends it again
      """
      FAILED
    }

    interface OrderDelivery {
      _id: ID!
      provider: DeliveryProvider
      status: OrderDeliveryStatus
      delivered: DateTimeISO
      """
      Gross amount the order charges for the delivery (fees, discounts and taxes), null while not priced
      """
      fee: Price
      discounts: [OrderDeliveryDiscount!]
    }

    type OrderDeliveryPickUp implements OrderDelivery {
      _id: ID!
      provider: DeliveryProvider
      status: OrderDeliveryStatus
      delivered: DateTimeISO
      fee: Price
      discounts: [OrderDeliveryDiscount!]
      activePickUpLocation: PickUpLocation
    }

    type OrderDeliveryShipping implements OrderDelivery {
      _id: ID!
      provider: DeliveryProvider
      status: OrderDeliveryStatus
      delivered: DateTimeISO
      fee: Price
      discounts: [OrderDeliveryDiscount!]
      address: Address
    }
  `,
];
