export default [
  /* GraphQL */ `
    type Dispatch {
      deliveryProvider: DeliveryProvider
      warehousingProvider: WarehousingProvider
      shipping: DateTimeISO
      earliestDelivery: DateTimeISO
    }
  `,
];
