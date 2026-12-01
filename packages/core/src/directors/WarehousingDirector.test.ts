import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { WarehousingDirector } from './WarehousingDirector.ts';
import { WarehousingAdapter, type IWarehousingAdapter, type TokenHolds } from './WarehousingAdapter.ts';
import { pluginRegistry } from '../plugins/PluginRegistry.ts';

const createAdapter = (
  key: string,
  answers: { isActive: boolean; isInvalidateable?: boolean; tokenMetadata?: any },
): IWarehousingAdapter => ({
  ...WarehousingAdapter,
  key: `shop.unchained.tests.warehousing.${key}`,
  label: key,
  version: '1.0.0',
  typeSupported: () => true,
  actions: (configuration, context) => ({
    ...WarehousingAdapter.actions(configuration, context),
    isActive: () => answers.isActive,
    isInvalidateable: async () => answers.isInvalidateable ?? true,
    tokenMetadata: async () => answers.tokenMetadata ?? null,
  }),
});

const testPlugin = {
  key: 'shop.unchained.tests.warehousing-director',
  label: 'Warehousing director tests',
  version: '1.0.0',
  adapters: [
    createAdapter('inactive', { isActive: false, isInvalidateable: true, tokenMetadata: { name: 'x' } }),
    createAdapter('closed', { isActive: true, isInvalidateable: false, tokenMetadata: null }),
    createAdapter('open', { isActive: true, isInvalidateable: true, tokenMetadata: { name: 'open' } }),
  ],
};

const provider = (key: string) =>
  ({
    _id: key,
    type: 'VIRTUAL',
    adapterKey: `shop.unchained.tests.warehousing.${key}`,
    configuration: [],
  }) as any;

const context = {
  token: { _id: 'token', tokenSerialNumber: '1' },
  product: { _id: 'product' },
  quantity: 1,
  referenceDate: new Date(),
} as any;

describe('WarehousingDirector across several virtual providers', () => {
  before(() => {
    pluginRegistry.register(testPlugin);
  });
  after(() => {
    pluginRegistry.clear();
  });

  it('isInvalidateable: the first active provider decides, a later provider cannot override false', async () => {
    const result = await WarehousingDirector.isInvalidateable(
      [provider('inactive'), provider('closed'), provider('open')],
      context,
      { modules: {} as any },
    );
    assert.equal(result, false);
  });

  it('isInvalidateable: skips inactive providers', async () => {
    const result = await WarehousingDirector.isInvalidateable(
      [provider('inactive'), provider('open'), provider('closed')],
      context,
      { modules: {} as any },
    );
    assert.equal(result, true);
  });

  it('isInvalidateable: null without an active provider', async () => {
    const result = await WarehousingDirector.isInvalidateable([provider('inactive')], context, {
      modules: {} as any,
    });
    assert.equal(result, null);
  });

  it('tokenMetadata: the first active provider decides, even when it has no metadata', async () => {
    assert.equal(
      await WarehousingDirector.tokenMetadata(
        [provider('inactive'), provider('closed'), provider('open')],
        context,
        { modules: {} as any },
      ),
      null,
    );
    assert.deepEqual(
      await WarehousingDirector.tokenMetadata(
        [provider('inactive'), provider('open'), provider('closed')],
        context,
        { modules: {} as any },
      ),
      { name: 'open' },
    );
  });
});

describe('WarehousingDirector protection and holds delegates', () => {
  const calls: [string, unknown][] = [];
  const recordingHolds = () =>
    ({
      reserveTokens: async (input) => {
        calls.push(['reserveTokens', input]);
        return 7;
      },
      releaseTokenReservations: async (orderId) => {
        calls.push(['releaseTokenReservations', orderId]);
      },
      restockTokens: async (input) => {
        calls.push(['restockTokens', input]);
      },
    }) as unknown as TokenHolds;
  const snapshotAdapter: IWarehousingAdapter = {
    ...createAdapter('snapshot', { isActive: true }),
    protection: {
      supply: async ({ product }) => product.meta?.snapshot,
      protectedQuantity: async ({ orderId }) => (orderId === 'waitlist' ? 0 : 1),
    },
    holds: recordingHolds,
  };
  const ledger = (allProviders: any[]) => ({
    allProviders: async () => allProviders,
    reserveTokens: async (input) => {
      calls.push(['ledger.reserveTokens', input]);
      return null;
    },
    releaseTokenReservations: async (orderId) => {
      calls.push(['ledger.releaseTokenReservations', orderId]);
    },
    restockTokens: async (input) => {
      calls.push(['ledger.restockTokens', input]);
    },
  });
  const event = { _id: 'event', type: 'TOKENIZED_PRODUCT', tokenization: { supply: 5 } } as any;

  before(() => {
    pluginRegistry.register(testPlugin);
    pluginRegistry.register({ ...testPlugin, key: 'snapshot', adapters: [snapshotAdapter] });
  });
  after(() => {
    pluginRegistry.clear();
  });
  beforeEach(() => {
    calls.length = 0;
  });

  it('reserveTokens hands the owner supply and protected quantity to the owner holds', async () => {
    const modules = { warehousing: ledger([provider('snapshot')]) } as any;
    const product = { ...event, meta: { snapshot: 3 } };
    assert.equal(
      await WarehousingDirector.reserveTokens({ product, orderId: 'cart', quantity: 2 }, { modules }),
      7,
    );
    assert.deepEqual(calls, [
      [
        'reserveTokens',
        {
          productId: 'event',
          orderId: 'cart',
          quantity: 2,
          expires: undefined,
          supply: 3,
          protectedQuantity: 1,
        },
      ],
    ]);
  });

  it('without an owner the product supply and the ledger decide', async () => {
    const modules = { warehousing: ledger([]) } as any;
    await WarehousingDirector.reserveTokens(
      { product: event, orderId: 'cart', quantity: 1 },
      { modules },
    );
    assert.deepEqual(calls, [
      [
        'ledger.reserveTokens',
        {
          productId: 'event',
          orderId: 'cart',
          quantity: 1,
          expires: undefined,
          supply: 5,
          protectedQuantity: 0,
        },
      ],
    ]);
  });

  it('order-level operations reach every distinct holds delegate once', async () => {
    const modules = { warehousing: ledger([]) } as any;
    await WarehousingDirector.releaseTokenReservations({ orderId: 'cart' }, { modules });
    assert.deepEqual(calls.toSorted(), [
      ['ledger.releaseTokenReservations', 'cart'],
      ['releaseTokenReservations', 'cart'],
    ]);
  });

  it('a cancelled token goes back to the holds of the provider that issued it', async () => {
    const modules = { warehousing: ledger([provider('snapshot')]) } as any;
    const token = { productId: 'event', quantity: 1 } as any;
    await WarehousingDirector.restockTokens(
      { token: { ...token, warehousingProviderId: 'snapshot' }, quantity: 1 },
      { modules },
    );
    await WarehousingDirector.restockTokens({ token, quantity: 1 }, { modules });
    assert.deepEqual(calls, [
      ['restockTokens', { productId: 'event', quantity: 1 }],
      ['ledger.restockTokens', { productId: 'event', quantity: 1 }],
    ]);
  });
});
