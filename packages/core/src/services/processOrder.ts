import {
  type Order,
  type OrderDelivery,
  OrderDeliveryStatus,
  type OrderPayment,
  OrderPaymentStatus,
  type OrderPosition,
  OrderStatus,
} from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createEnrollmentFromCheckoutService } from './createEnrollmentFromCheckout.ts';
import { type Product, ProductType } from '@unchainedshop/core-products';
import { WarehousingProviderType } from '@unchainedshop/core-warehousing';
import { WarehousingDirector, DeliveryDirector, PaymentDirector } from '../directors/index.ts';
import { fulfillQuotationService } from './fulfillQuotation.ts';
import { addMessageService } from './addMessage.ts';
import { reserveOrderTokensService } from './reserveOrderTokens.ts';
import { createLogger } from '@unchainedshop/logger';
import { createServiceError } from '../errors.ts';

const logger = createLogger('unchained:core:processOrder');

/**
 * Checks if auto-confirmation is enabled for the order based on payment and delivery settings.
 */
const isAutoConfirmationEnabled = async (
  {
    order,
    orderPayment,
    orderDelivery,
  }: {
    order: Order;
    orderPayment: OrderPayment;
    orderDelivery: OrderDelivery;
  },
  modules: Modules,
) => {
  if (orderPayment.status !== OrderPaymentStatus.PAID) {
    const paymentProvider = await modules.payment.paymentProviders.findProvider({
      paymentProviderId: orderPayment.paymentProviderId,
    });
    if (!paymentProvider)
      throw createServiceError(
        'PaymentProviderNotFoundError',
        `Payment provider not found: ${orderPayment.paymentProviderId}`,
      );
    const actions = await PaymentDirector.actions(
      paymentProvider,
      { order, orderPayment, userId: order.userId },
      { modules },
    );
    if (!actions.isPayLaterAllowed()) return false;
  }

  if (orderDelivery.status !== OrderDeliveryStatus.DELIVERED) {
    const deliveryProvider = await modules.delivery.findProvider({
      deliveryProviderId: orderDelivery.deliveryProviderId,
    });
    if (!deliveryProvider)
      throw createServiceError(
        'DeliveryProviderNotFoundError',
        `Delivery provider not found: ${orderDelivery.deliveryProviderId}`,
      );
    const director = await DeliveryDirector.actions(
      deliveryProvider,
      { order, orderDelivery },
      { modules },
    );
    if (!director.isAutoReleaseAllowed()) return false;
  }

  return true;
};

const findNextStatus = async (
  status: OrderStatus | null,
  order: Order,
  modules: Modules,
): Promise<OrderStatus | null> => {
  if (status === null) {
    return OrderStatus.PENDING;
  }

  if (status === OrderStatus.FULFILLED || status === OrderStatus.REJECTED) {
    // Final!
    return status;
  }

  const orderPayment =
    order.paymentId &&
    (await modules.orders.payments.findOrderPayment({
      orderPaymentId: order.paymentId,
    }));
  if (!orderPayment) return status;

  const orderDelivery =
    order.deliveryId &&
    (await modules.orders.deliveries.findDelivery({
      orderDeliveryId: order.deliveryId,
    }));
  if (!orderDelivery) return status;

  // Ok, we have a payment and a delivery and the correct status,
  // let's check if we can auto-confirm or auto-fulfill
  if (status === OrderStatus.PENDING) {
    if (await isAutoConfirmationEnabled({ order, orderPayment, orderDelivery }, modules)) {
      return OrderStatus.CONFIRMED;
    }
  }
  if (status === OrderStatus.CONFIRMED) {
    const readyForFulfillment =
      orderDelivery.status === OrderDeliveryStatus.DELIVERED &&
      orderPayment.status === OrderPaymentStatus.PAID;
    if (readyForFulfillment) {
      return OrderStatus.FULFILLED;
    }
  }

  return status;
};

const statusMessageTemplate = (status: OrderStatus | null, previousStatus: OrderStatus | null) => {
  if (status === previousStatus) return null;
  if (status === OrderStatus.CONFIRMED) return 'ORDER_CONFIRMATION';
  if (status === OrderStatus.REJECTED) return 'ORDER_REJECTION';
  if (status === OrderStatus.PENDING && previousStatus === null) return 'ORDER_CONFIRMATION';
  return null;
};

/**
 * Service function to process an order through its lifecycle.
 *
 * Note: This function uses `this: Modules` binding pattern for dependency injection.
 * When calling this service, use `.bind(modules)` or `.call(modules, ...)` to provide
 * the modules context. This pattern allows services to access all modules without
 * explicit parameter passing, improving code readability and reducing coupling.
 *
 * @example
 * ```typescript
 * const result = await processOrderService.bind(modules)(order, transactionContext);
 * ```
 */
export async function processOrderService(
  this: Modules,
  initialOrder: Order,
  orderTransactionContext: {
    paymentContext?: any;
    deliveryContext?: any;
    comment?: string;
    nextStatus?: OrderStatus;
  },
) {
  const {
    paymentContext,
    deliveryContext,
    nextStatus: forceNextStatus,
    comment,
  } = orderTransactionContext;

  const orderId = initialOrder._id;
  let order = initialOrder;
  let nextStatus = forceNextStatus || (await findNextStatus(initialOrder.status, order, this));

  const changeStatus = async (status: OrderStatus | null) => {
    const previousStatus = order.status;
    if (previousStatus === null) await reserveOrderTokensService.call(this, order, { expires: null });
    order = (await this.orders.updateStatus(orderId, { status, info: comment })) as Order;
    if (order.status === OrderStatus.REJECTED) await this.warehousing.releaseTokenReservations(orderId);
    const template = statusMessageTemplate(order.status, previousStatus);
    if (template) {
      const user = await this.users.findUserById(order.userId);
      await addMessageService.bind(this)(template, {
        locale: this.users.userLocale(user).baseName,
        orderId,
      });
    }
    return order;
  };

  if (nextStatus === OrderStatus.PENDING) {
    // auto charge during transition to pending
    await PaymentDirector.chargeOrderPayment(
      order,
      { userId: order.userId, transactionContext: paymentContext },
      { modules: this },
    );
    nextStatus = await findNextStatus(nextStatus, order, this);
  }

  if (nextStatus === OrderStatus.REJECTED) {
    // auto cancel during transition to rejected
    await PaymentDirector.cancelOrderPayment(
      order,
      { userId: order.userId, transactionContext: paymentContext },
      { modules: this },
    );
  }

  if (nextStatus === OrderStatus.CONFIRMED) {
    // confirm pre-authorized payments
    await PaymentDirector.confirmOrderPayment(
      order,
      { userId: order.userId, transactionContext: paymentContext },
      { modules: this },
    );
    if (order.status !== OrderStatus.CONFIRMED) {
      // we have to stop here shortly to complete the confirmation
      // before auto delivery is started, else we have no chance to create
      // numbers that are needed for delivery
      await changeStatus(OrderStatus.CONFIRMED);

      // TODO: What happens if this THROWS?
      // Tokenization would be skipped?
      // Enrollments will not be there?
      // Quotations would not fulfil?
      await DeliveryDirector.sendOrderDelivery(order, deliveryContext, { modules: this });

      const orderPositions = await this.orders.positions.findOrderPositions({ orderId });
      const mappedProductOrderPositions = await Promise.all(
        orderPositions.map(async (orderPosition) => {
          const product = (await this.products.findProduct({
            productId: orderPosition.productId,
          })) as Product;
          return {
            orderPosition,
            product,
          };
        }),
      );
      const tokenizedItems = mappedProductOrderPositions.filter(
        (item) => item.product?.type === ProductType.TOKENIZED_PRODUCT,
      ) as { orderPosition: OrderPosition; product: Product }[];

      if (tokenizedItems.length > 0) {
        // Give virtual warehouse a chance to instantiate new virtual objects
        const virtualProviders = (await this.warehousing.allProviders()).filter(
          ({ type }) => type === WarehousingProviderType.VIRTUAL,
        );

        for (const { orderPosition, product } of tokenizedItems) {
          await this.warehousing.sellTokens({
            productId: product._id,
            orderId,
            quantity: orderPosition.quantity,
          });
          for (const virtualProvider of virtualProviders) {
            const adapterActions = await WarehousingDirector.actions(
              virtualProvider,
              {
                order,
                orderPosition,
                product,
                quantity: orderPosition.quantity,
                referenceDate: order.ordered,
              },
              { modules: this },
            );
            const isActive = await adapterActions.isActive();
            if (isActive) {
              const tokens = await adapterActions.tokenize();
              await this.warehousing.createTokens(tokens);
            }
          }
        }
      }

      // Enrollments: Generate enrollments for plan products
      const planItems = mappedProductOrderPositions.filter(
        (item) => item.product?.type === ProductType.PLAN_PRODUCT && !order.originEnrollmentId,
      );
      if (planItems.length > 0) {
        await createEnrollmentFromCheckoutService.bind(this)(order, {
          items: planItems,
          context: {
            paymentContext,
            deliveryContext,
          },
        });
      }

      // Quotations: If we came here, the checkout succeeded, so we can fulfill underlying quotations
      const quotationItems = mappedProductOrderPositions.filter(
        (item) => item.orderPosition.quotationId,
      ) as { orderPosition: OrderPosition & { quotationId: string }; product: Product }[];

      await Promise.all(
        quotationItems.map(async ({ orderPosition }) => {
          const quotation = await this.quotations.findQuotation({
            quotationId: orderPosition.quotationId,
          });
          if (!quotation) {
            // Quotation may have been deleted or the reference is stale
            // Log warning but continue processing other quotations
            logger.warn('Quotation not found during order fulfillment', {
              orderId,
              orderPositionId: orderPosition._id,
              quotationId: orderPosition.quotationId,
            });
            return;
          }
          await fulfillQuotationService.bind(this)(quotation, {
            orderId,
            orderPositionId: orderPosition._id,
          });
        }),
      );
    }

    nextStatus = await findNextStatus(nextStatus, order, this);
  }

  return changeStatus(nextStatus);
}

export async function processOrderUnderLocks(
  this: Modules,
  order: Order,
  orderTransactionContext: Parameters<typeof processOrderService>[1],
  markLockedOrder?: (lockedOrder: Order) => Promise<unknown>,
) {
  await using lock = await this.orders.acquireLock(order._id, 'confirm-reject');
  const lockedOrder = await this.orders.findOrder({ orderId: order._id });
  if (!lockedOrder) return null;
  await markLockedOrder?.(lockedOrder);
  return await processOrderService.call(this, lockedOrder, orderTransactionContext);
}

export async function processOrderUnderLockService(
  this: Modules,
  order: Order,
  orderTransactionContext: Parameters<typeof processOrderService>[1],
) {
  return await processOrderUnderLocks.call(this, order, orderTransactionContext);
}
