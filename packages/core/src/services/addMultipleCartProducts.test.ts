import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { ordersSettings } from '@unchainedshop/core-orders';
import type { Modules } from '../modules.ts';
import { addMultipleCartProductsService } from './addMultipleCartProducts.ts';

test('addMultipleCartProducts adds nothing when a product does not exist', async () => {
  const addProductItem = mock.fn();
  const modules = {
    orders: { positions: { addProductItem } },
    products: {
      findProduct: async ({ productId }) => (productId === 'missing' ? null : { _id: productId }),
      resolveOrderableProduct: async (product) => product,
    },
  } as unknown as Modules;
  const items = ['product', 'missing'].map((productId) => ({ productId, quantity: 1 }));
  await assert.rejects(addMultipleCartProductsService.call(modules, { order: { _id: 'cart' }, items }), {
    name: 'ProductNotFoundError',
  });
  assert.equal(addProductItem.mock.callCount(), 0);
});

test('addMultipleCartProducts restores the cart and its reservations when a product sold out', async (t) => {
  t.mock.method(ordersSettings, 'validateOrderPosition', async () => undefined);
  const addProductItem = mock.fn(async ({ productId, quantity }) =>
    productId === 'ticket'
      ? { _id: 'ticket-position', productId, quantity: 1 + quantity }
      : { _id: `${productId}-position`, productId, quantity },
  );
  const updateProductItem = mock.fn();
  const deletePosition = mock.fn();
  const releaseTokenReservations = mock.fn(async () => undefined);
  const modules = {
    orders: {
      positions: {
        addProductItem,
        updateProductItem,
        delete: deletePosition,
        findOrderPositions: async () => [{ _id: 'ticket-position', productId: 'ticket', quantity: 1 }],
      },
    },
    products: {
      findProduct: async ({ productId }) => ({ _id: productId, type: 'TOKENIZED_PRODUCT' }),
      resolveOrderableProduct: async (product) => product,
    },
    warehousing: {
      reserveTokens: async ({ productId }) => (productId === 'sold-out' ? 0 : null),
      releaseTokenReservations,
      allProviders: async () => [],
    },
  } as unknown as Modules;
  const items = ['ticket', 'shirt', 'sold-out'].map((productId) => ({ productId, quantity: 2 }));

  await assert.rejects(addMultipleCartProductsService.call(modules, { order: { _id: 'cart' }, items }), {
    name: 'ProductSoldOutError',
  });
  assert.deepEqual(updateProductItem.mock.calls[0].arguments, [
    { orderPositionId: 'ticket-position', quantity: 1, configuration: null },
  ]);
  assert.deepEqual(deletePosition.mock.calls[0].arguments, ['shirt-position']);
  assert.deepEqual(releaseTokenReservations.mock.calls[0].arguments, ['cart', { ticket: 1 }]);
});
