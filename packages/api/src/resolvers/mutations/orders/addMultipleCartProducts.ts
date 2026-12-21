import { log } from '@unchainedshop/logger';
import type { Context } from '../../../context.ts';
import {
  ProductNotFoundError,
  ProductSoldOutError,
  OrderQuantityTooLowError,
  ProductWrongStatusError,
  mapServiceError,
} from '../../../errors.ts';
import { lockCart } from '../../loadCart.ts';

export default async function addMultipleCartProducts(
  root: never,
  params: {
    orderId: string;
    items: {
      productId: string;
      quantity: number;
      configuration?: { key: string; value: string }[];
    }[];
  },
  context: Context,
) {
  const { modules, services, userId } = context;
  const { orderId, items } = params;

  log(`mutation addMultipleCartProducts ${JSON.stringify(items)}`, { userId, orderId });

  for (const { productId, quantity } of items) {
    const product = await modules.products.findProduct({ productId });
    if (!product) throw new ProductNotFoundError({ productId });
    if (quantity < 1) throw new OrderQuantityTooLowError({ quantity, productId });
  }

  await using order = await lockCart(context, orderId);

  try {
    await services.orders.addMultipleCartProducts({ order, items }, context);
  } catch (error) {
    if (error.cause === 'PRODUCT_INACTIVE') throw new ProductWrongStatusError();
    throw mapServiceError(error, {
      ProductSoldOutError,
      ProductNotFoundError,
      InvalidQuantityError: OrderQuantityTooLowError,
    });
  }

  return await services.orders.updateCalculation(order._id);
}
