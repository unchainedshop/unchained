export default [
  /* GraphQL */ `
    enum EnrollmentStatus {
      """
      Initial
      """
      INITIAL

      """
      Active Enrollment
      """
      ACTIVE

      """
      Paused because of overdue payments
      """
      PAUSED

      """
      Manually suspended by admin
      """
      SUSPENDED

      """
      Terminated / Ended enrollment
      """
      TERMINATED
    }

    enum EnrollmentTerminationReason {
      USER_REQUESTED
      PAYMENT_FAILED
      EXPIRED
      ADMIN_ACTION
      OTHER
    }

    type EnrollmentPlan {
      product: PlanProduct!
      quantity: Int!
      configuration: [ProductConfigurationParameter!]
    }

    type EnrollmentPayment {
      provider: PaymentProvider
    }

    type EnrollmentDelivery {
      provider: DeliveryProvider
    }

    type EnrollmentPeriod {
      start: DateTimeISO!
      end: DateTimeISO!
      isTrial: Boolean!
      order: Order
    }

    """
    Enrollment
    """
    type Enrollment {
      _id: ID!
      billingAddress: Address
      contact: Contact
      country: Country
      created: DateTimeISO!
      currency: Currency
      delivery: EnrollmentDelivery
      enrollmentNumber: String
      """
      When the enrollment ends (scheduled or past), null while it renews
      """
      expires: DateTimeISO
      resumeAt: DateTimeISO
      contractStartDate: DateTimeISO
      minimumCommitmentEnd: DateTimeISO
      cancellationReason: EnrollmentTerminationReason
      cancellationComment: String
      isExpired(referenceDate: Timestamp): Boolean
      payment: EnrollmentPayment
      periods: [EnrollmentPeriod!]!
      plan: EnrollmentPlan!
      status: EnrollmentStatus!
      updated: DateTimeISO
      user: User!
    }
  `,
];
