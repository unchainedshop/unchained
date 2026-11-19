import { type Order, ordersSettings } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { supportedDeliveryProvidersService } from './supportedDeliveryProviders.ts';
import { supportedPaymentProvidersService } from './supportedPaymentProviders.ts';

export async function validateOrderService(this: Modules, order: Order) {
  if (!order.contact) throw createServiceError('ContactMissingError', 'Contact data not provided');
  if (!order.billingAddress)
    throw createServiceError('BillingAddressMissingError', 'Billing address not provided');

  const orderDelivery =
    order.deliveryId &&
    (await this.orders.deliveries.findDelivery({ orderDeliveryId: order.deliveryId }));
  const supportedDeliveryProviders = await supportedDeliveryProvidersService.bind(this)({ order });
  if (
    !orderDelivery ||
    !supportedDeliveryProviders.some(({ _id }) => _id === orderDelivery.deliveryProviderId)
  )
    throw createServiceError('NoDeliveryProviderError', 'No delivery provider selected');

  const orderPayment =
    order.paymentId &&
    (await this.orders.payments.findOrderPayment({ orderPaymentId: order.paymentId }));
  const supportedPaymentProviders = await supportedPaymentProvidersService.bind(this)({ order });
  if (
    !orderPayment ||
    !supportedPaymentProviders.some(({ _id }) => _id === orderPayment.paymentProviderId)
  )
    throw createServiceError('NoPaymentProviderError', 'No payment provider selected');

  const orderPositions = await this.orders.positions.findOrderPositions({ orderId: order._id });
  if (orderPositions.length === 0) {
    throw createServiceError('NoItemsError', 'No items to checkout');
  }

  for (const orderPosition of orderPositions) {
    const product = await this.products.findProduct({
      productId: orderPosition.productId,
    });

    await ordersSettings.validateOrderPosition(
      {
        order,
        product,
        configuration: orderPosition.configuration,
        quantityDiff: 0,
      },
      { modules: this },
    );

    const quotation =
      orderPosition.quotationId &&
      (await this.quotations.findQuotation({
        quotationId: orderPosition.quotationId,
      }));
    if (quotation && !this.quotations.isProposalValid(quotation)) {
      throw createServiceError(
        'QuotationInvalidError',
        'Quotation expired or fulfilled, please request a new offer',
      );
    }
  }
}
