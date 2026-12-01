export default [
  /* GraphQL */ `
    enum ProductPlanConfigurationInterval {
      HOURS
      DAYS
      WEEKS
      MONTHS
      YEARS
    }

    enum ProductPlanUsageCalculationType {
      LICENSED
      METERED
    }

    type ProductPlanConfiguration @cacheControl(maxAge: 180) {
      usageCalculationType: ProductPlanUsageCalculationType!
      billingInterval: ProductPlanConfigurationInterval!
      billingIntervalCount: Int
      trialInterval: ProductPlanConfigurationInterval
      trialIntervalCount: Int
      minimumCommitmentPeriods: Int
    }

    input UpdateProductPlanInput {
      usageCalculationType: ProductPlanUsageCalculationType!
      billingInterval: ProductPlanConfigurationInterval!
      billingIntervalCount: Int
      trialInterval: ProductPlanConfigurationInterval
      trialIntervalCount: Int
      minimumCommitmentPeriods: Int
    }

    """
    Plan (Virtual Product that somebody can enroll to)
    """
    type PlanProduct implements Product @cacheControl(maxAge: 180) {
      _id: ID!
      sequence: Int!
      status: ProductStatus!
      tags: [LowerCaseString!]
      created: DateTimeISO
      updated: DateTimeISO
      published: DateTimeISO
      media(limit: Int = 10, offset: Int = 0, tags: [LowerCaseString!]): [ProductMedia!]!
      texts(forceLocale: Locale): ProductTexts
      catalogPrice(quantity: Int = 1, currencyCode: String): Price
      leveledCatalogPrices(currencyCode: String): [PriceLevel!]!
      simulatedPrice(
        currencyCode: String
        useNetPrice: Boolean = false
        quantity: Int = 1
        configuration: [ProductConfigurationParameterInput!]
      ): Price @cacheControl(scope: PRIVATE)
      assortmentPaths(forceLocale: Locale): [ProductAssortmentPath!]!
      proxies: [ConfigurableOrBundleProduct!]!
      siblings(
        assortmentId: ID
        limit: Int = 10
        offset: Int = 0
        includeInactive: Boolean = false
      ): [Product!]!
      salesUnit: String
      salesQuantityPerUnit: String
      defaultOrderQuantity: Int
      reviews(
        limit: Int = 10
        offset: Int = 0
        sort: [SortOptionInput!]
        queryString: String
      ): [ProductReview!]!
      reviewsCount(queryString: String): Int!
      plan: ProductPlanConfiguration
    }
  `,
];
