export default [
  /* GraphQL */ `
    type Price @cacheControl(maxAge: 60) {
      isTaxable: Boolean!
      isNetPrice: Boolean!
      amount: SafeInt!
      currencyCode: String!
    }

    type PriceRange @cacheControl(maxAge: 60) {
      minPrice: Price!
      maxPrice: Price!
    }
  `,
];
