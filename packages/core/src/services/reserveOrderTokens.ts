import type { Order, OrderPosition } from '@unchainedshop/core-orders';
import { type Product, ProductType } from '@unchainedshop/core-products';
import { warehousingSettings } from '@unchainedshop/core-warehousing';
import type { Modules } from '../modules.ts';
import { createServiceError } from '../errors.ts';
import { WarehousingDirector } from '../directors/index.ts';

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60000);

const reservationExpiry = {
  checkout: () => inMinutes(warehousingSettings.reservationExpiresInMinutes),
  payment: () => inMinutes(warehousingSettings.paymentReservationExpiresInMinutes),
  confirmation: () => null,
};

export const quantitiesByProduct = (positions: Pick<OrderPosition, 'productId' | 'quantity'>[]) => {
  const quantities: Record<string, number> = {};
  for (const { productId, quantity } of positions) {
    quantities[productId] = (quantities[productId] ?? 0) + quantity;
  }
  return quantities;
};

async function reserveProductTokens(
  this: Modules,
  order: Order,
  product: Product,
  { quantity, inOrder = quantity }: { quantity: number; inOrder?: number },
  expires?: Date | null,
) {
  const available = await WarehousingDirector.reserveTokens(
    { product, orderId: order._id, quantity, expires },
    { modules: this },
  );
  if (available !== null && quantity > available) {
    throw createServiceError('ProductSoldOutError', `Not enough units of ${product._id} left`, {
      productId: product._id,
      available: Math.max(0, available - inOrder),
    });
  }
}

export async function reserveCartTokens(
  this: Modules,
  { order, product, quantityDiff }: { order: Order; product: Product; quantityDiff: number },
) {
  if (product.type !== ProductType.TOKENIZED_PRODUCT) return;
  const positions = await this.orders.positions.findOrderPositions({ orderId: order._id });
  const inOrder = quantitiesByProduct(positions)[product._id] ?? 0;
  await reserveProductTokens.call(this, order, product, { quantity: inOrder + quantityDiff, inOrder });
}

export async function reserveOrderTokensService(
  this: Modules,
  order: Order,
  until: keyof typeof reservationExpiry,
) {
  if (!this.orders.isCart(order)) return;
  const expires = reservationExpiry[until]();
  const positions = await this.orders.positions.findOrderPositions({ orderId: order._id });
  for (const [productId, quantity] of Object.entries(quantitiesByProduct(positions))) {
    const product = await this.products.findProduct({ productId });
    if (product?.type === ProductType.TOKENIZED_PRODUCT) {
      await reserveProductTokens.call(this, order, product, { quantity }, expires);
    }
  }
}
