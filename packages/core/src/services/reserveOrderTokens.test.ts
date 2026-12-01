import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { warehousingSettings } from '@unchainedshop/core-warehousing';
import { reserveOrderTokensService } from './reserveOrderTokens.ts';

const modulesFor = (reserveTokens: (...args: any[]) => Promise<number | null>) =>
  ({
    orders: {
      isCart: (order: { status: string | null }) => order.status === null,
      positions: {
        findOrderPositions: async () => [
          { productId: 'ticket', quantity: 2 },
          { productId: 'shirt', quantity: 1 },
          { productId: 'ticket', quantity: 1 },
        ],
      },
    },
    products: {
      findProduct: async ({ productId }: { productId: string }) => ({
        _id: productId,
        type: productId === 'ticket' ? 'TOKENIZED_PRODUCT' : 'SIMPLE_PRODUCT',
        tokenization: { supply: 10 },
      }),
    },
    warehousing: { reserveTokens, allProviders: async () => [] },
  }) as any;

const cart = { _id: 'cart', status: null } as any;

describe('reserveOrderTokensService', () => {
  it('reserves the tokens of a cart for its checkout, its payment or until confirmation', async () => {
    const reserveTokens = mock.fn(async () => 7);
    const modules = modulesFor(reserveTokens);
    for (const until of ['checkout', 'payment', 'confirmation'] as const) {
      await reserveOrderTokensService.call(modules, cart, until);
    }
    await reserveOrderTokensService.call(
      modules,
      { _id: 'placed', status: 'PENDING' } as any,
      'payment',
    );

    const reservations = reserveTokens.mock.calls.map(({ arguments: [input] }) => input);
    assert.deepEqual(
      reservations.map(({ productId, orderId, quantity, supply }) => [
        productId,
        orderId,
        quantity,
        supply,
      ]),
      Array.from({ length: 3 }, () => ['ticket', 'cart', 3, 10]),
    );
    assert.deepEqual(
      reservations.map(({ expires }) => expires && Math.round((expires - Date.now()) / 60000)),
      [
        warehousingSettings.reservationExpiresInMinutes,
        warehousingSettings.paymentReservationExpiresInMinutes,
        null,
      ],
    );
  });

  it('refuses the order when its tokens sold out', async () => {
    const modules = modulesFor(async () => 2);
    await assert.rejects(reserveOrderTokensService.call(modules, cart, 'checkout'), {
      name: 'ProductSoldOutError',
      details: { productId: 'ticket', available: 0 },
    });
  });
});
