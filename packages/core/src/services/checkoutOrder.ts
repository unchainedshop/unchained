import { OrderStatus } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { nextUserCartService } from './nextUserCart.ts';
import { validateOrderService } from './validateOrder.ts';
import { processOrderService } from './processOrder.ts';
import type { User } from '@unchainedshop/core-users';
import { reserveOrderDiscountsForCheckout } from './reserveOrderDiscountsForCheckout.ts';
import { reserveOrderQuotationsForCheckout } from './reserveOrderQuotationsForCheckout.ts';
import { reserveOrderTokensService } from './reserveOrderTokens.ts';

/**
 * Service function to checkout an order.
 *
 * Note: This function uses `this: Modules` binding pattern for dependency injection.
 * When calling this service, use `.bind(modules)` or `.call(modules, ...)` to provide
 * the modules context. This pattern allows services to access all modules without
 * explicit parameter passing, improving code readability and reducing coupling.
 *
 * @example
 * ```typescript
 * const result = await checkoutOrderService.bind(modules)(orderId, transactionContext);
 * // or
 * const result = await checkoutOrderService.call(modules, orderId, transactionContext);
 * ```
 */
export async function checkoutOrderService(
  this: Modules,
  orderId: string,
  transactionContext: {
    expectedPaymentId?: string;
    paymentContext?: any;
    deliveryContext?: any;
    comment?: string;
    nextStatus?: OrderStatus;
  },
) {
  await using lock = await this.orders.acquireLock(orderId, 'checkout');
  let discounts: Awaited<ReturnType<typeof reserveOrderDiscountsForCheckout>> | undefined;
  let quotations: Awaited<ReturnType<typeof reserveOrderQuotationsForCheckout>> | undefined;

  try {
    const order = await this.orders.findOrder({ orderId });
    if (!order) return null;
    if (
      transactionContext.expectedPaymentId !== undefined &&
      order.paymentId !== transactionContext.expectedPaymentId
    ) {
      throw createServiceError('OrderPaymentChangedError', 'The selected order payment has changed');
    }
    if (order.status !== null) return order;

    await validateOrderService.bind(this)(order);
    await reserveOrderTokensService.call(this, order, 'checkout');
    quotations = await reserveOrderQuotationsForCheckout.call(this, order);
    discounts = await reserveOrderDiscountsForCheckout.call(this, order);
    const processedOrder = await processOrderService.bind(this)(order, transactionContext);

    // After checkout, store last checkout information on user
    if (processedOrder.billingAddress) {
      await this.users.updateLastBillingAddress(processedOrder.userId, processedOrder.billingAddress);
    }
    if (processedOrder.contact) {
      await this.users.updateLastContact(processedOrder.userId, processedOrder.contact);
    }
    // Then eventually build next cart
    const user = (await this.users.findUserById(processedOrder.userId)) as User;
    const locale = this.users.userLocale(user);
    await nextUserCartService.bind(this)({
      user,
      countryCode: locale?.region || processedOrder.countryCode,
    });

    return processedOrder;
  } finally {
    await discounts?.release();
    await quotations?.release();
  }
}
