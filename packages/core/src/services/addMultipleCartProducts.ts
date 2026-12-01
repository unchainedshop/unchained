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

export async function addMultipleCartProductsService(
  this: Modules,
  { order, items }: { order: Order; items: CartProductItem[] },
  unchainedAPI: Record<string, any> = {},
): Promise<OrderPosition[]> {
  const cartProducts = await resolveCartProducts(this, items);
  const addedQuantities: Record<string, number> = {};
  for (const { product, quantity, configuration } of cartProducts) {
    addedQuantities[product._id] = (addedQuantities[product._id] ?? 0) + quantity;
    await ordersSettings.validateOrderPosition(
      { order, product, configuration, quantityDiff: addedQuantities[product._id] },
      { ...unchainedAPI, modules: this },
    );
  }

  const positionsBefore = await this.orders.positions.findOrderPositions({ orderId: order._id });
  try {
    for (const product of new Map(cartProducts.map(({ product }) => [product._id, product])).values()) {
      await reserveCartTokens.call(this, { order, product, quantityDiff: addedQuantities[product._id] });
    }
  } catch (error) {
    await WarehousingDirector.releaseTokenReservations(
      { orderId: order._id, keep: quantitiesByProduct(positionsBefore) },
      { modules: this },
    );
    throw error;
  }

  const positions: OrderPosition[] = [];
  for (const { originalProductId, product, quantity, configuration } of cartProducts) {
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
  return positions;
}
