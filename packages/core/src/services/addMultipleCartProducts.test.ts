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

const ticketModules = (reserveTokens: (input: { productId: string }) => Promise<number | null>) => {
  const addProductItem = mock.fn();
  const releaseTokenReservations = mock.fn(async () => undefined);
  const modules = {
    orders: {
      positions: {
        addProductItem,
        findOrderPositions: async () => [{ _id: 'ticket-position', productId: 'ticket', quantity: 1 }],
      },
    },
    products: {
      findProduct: async ({ productId }) => ({ _id: productId, type: 'TOKENIZED_PRODUCT' }),
      resolveOrderableProduct: async (product) => product,
    },
    warehousing: {
      reserveTokens: mock.fn(reserveTokens),
      releaseTokenReservations,
      allProviders: async () => [],
    },
  } as unknown as Modules;
  return { modules, addProductItem, releaseTokenReservations };
};

test('addMultipleCartProducts adds nothing and restores the reservations when a product sold out', async (t) => {
  t.mock.method(ordersSettings, 'validateOrderPosition', async () => undefined);
  const { modules, addProductItem, releaseTokenReservations } = ticketModules(async ({ productId }) =>
    productId === 'sold-out' ? 0 : null,
  );
  const items = ['ticket', 'shirt', 'sold-out'].map((productId) => ({ productId, quantity: 2 }));

  await assert.rejects(addMultipleCartProductsService.call(modules, { order: { _id: 'cart' }, items }), {
    name: 'ProductSoldOutError',
  });
  assert.equal(addProductItem.mock.callCount(), 0);
  assert.deepEqual(releaseTokenReservations.mock.calls[0].arguments, ['cart', { ticket: 1 }]);
});

test('addMultipleCartProducts validates and reserves the items of a product together', async (t) => {
  const validate = t.mock.method(ordersSettings, 'validateOrderPosition', async () => undefined);
  const { modules } = ticketModules(async () => null);
  const items = [2, 3].map((quantity) => ({ productId: 'ticket', quantity }));

  await addMultipleCartProductsService.call(modules, { order: { _id: 'cart' }, items });
  assert.deepEqual(
    validate.mock.calls.map(({ arguments: [{ quantityDiff }] }) => quantityDiff),
    [2, 5],
  );
  const { reserveTokens } = modules.warehousing as any;
  assert.deepEqual(
    reserveTokens.mock.calls.map(({ arguments: [{ quantity }] }) => quantity),
    [6],
  );
});
