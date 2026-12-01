import { ordersSettings, type Order, type OrderPosition } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { WarehousingDirector } from '../directors/index.ts';
import { quantitiesByProduct, reserveCartTokens } from './reserveOrderTokens.ts';

interface CartProductItem {
  productId: string;
  quantity: number;
  configuration?: { key: string; value: string }[];
}

const resolveCartProducts = (modules: Modules, items: CartProductItem[]) =>
  Promise.all(
    items.map(async ({ productId, quantity, configuration }) => {
      const originalProduct = await modules.products.findProduct({ productId });
      if (!originalProduct) {
        throw createServiceError('ProductNotFoundError', 'Product not found', { productId });
      }
      if (quantity < 1) {
        throw createServiceError('InvalidQuantityError', 'Invalid quantity', { productId, quantity });
      }
      const product = await modules.products.resolveOrderableProduct(originalProduct, { configuration });
      return { originalProductId: originalProduct._id, product, quantity, configuration };
    }),
  );

async function restoreCart(
  this: Modules,
  order: Order,
  positionsBefore: OrderPosition[],
  addedPositions: OrderPosition[],
) {
  const quantitiesBefore = new Map(positionsBefore.map(({ _id, quantity }) => [_id, quantity]));
  for (const orderPositionId of new Set(addedPositions.map(({ _id }) => _id))) {
    const quantity = quantitiesBefore.get(orderPositionId);
    if (quantity === undefined) await this.orders.positions.delete(orderPositionId);
    else
      await this.orders.positions.updateProductItem({ orderPositionId, quantity, configuration: null });
  }
  await WarehousingDirector.releaseTokenReservations(
    { orderId: order._id, keep: quantitiesByProduct(positionsBefore) },
    { modules: this },
  );
}

export async function addMultipleCartProductsService(
  this: Modules,
  { order, items }: { order: Order; items: CartProductItem[] },
  unchainedAPI: Record<string, any> = {},
): Promise<OrderPosition[]> {
  const cartProducts = await resolveCartProducts(this, items);
  const positionsBefore = await this.orders.positions.findOrderPositions({ orderId: order._id });
  const positions: OrderPosition[] = [];
  try {
    for (const { originalProductId, product, quantity, configuration } of cartProducts) {
      await ordersSettings.validateOrderPosition(
        { order, product, configuration, quantityDiff: quantity },
        { ...unchainedAPI, modules: this },
      );
      await reserveCartTokens.call(this, { order, product, quantityDiff: quantity });
      positions.push(
        await this.orders.positions.addProductItem({
          orderId: order._id,
          originalProductId,
          productId: product._id,
          quantity,
          configuration,
        }),
      );
    }
  } catch (error) {
    await restoreCart.call(this, order, positionsBefore, positions);
    throw error;
  }
  return positions;
}
