import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { getEmitAdapter, setEmitAdapter, type EmitAdapter } from '@unchainedshop/events';
import type { TokenSurrogate } from '../db/TokenSurrogateCollection.ts';
import type { TokenReservations } from '../db/TokenReservationsCollection.ts';
import { warehousingSettings } from '../warehousing-settings.ts';
import { configureWarehousingModule, type WarehousingModule } from './configureWarehousingModule.ts';

const token = (_id: string, productId: string, orderPositionId: string): TokenSurrogate => ({
  _id,
  userId: 'buyer',
  quantity: 1,
  tokenSerialNumber: _id,
  productId,
  orderPositionId,
  meta: {},
});

describe('createTokens', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;
  let warehousing: WarehousingModule;
  let emitAdapter: EmitAdapter;
  // Each emitted token, with whether it was stored when it was emitted
  let emitted: { token: TokenSurrogate; stored: Promise<number> }[];

  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server.getUri());
    db = client.db('warehousing-module-test');
    warehousing = await configureWarehousingModule({ db, migrationRepository: undefined as any });
    emitAdapter = getEmitAdapter();
    setEmitAdapter({
      publish(eventName, { payload }) {
        if (eventName !== 'TOKEN_CREATED') return;
        emitted.push({
          token: payload.token,
          stored: db.collection('token_surrogates').countDocuments({ _id: payload.token._id }),
        });
      },
      subscribe: () => undefined,
    });
  });

  beforeEach(async () => {
    emitted = [];
    await db.collection('token_surrogates').deleteMany({});
  });

  afterEach(async () => {
    await Promise.all(emitted.map(({ stored }) => stored));
  });

  after(async () => {
    setEmitAdapter(emitAdapter);
    await client?.close();
    await server?.stop();
  });

  it('emits TOKEN_CREATED for each token once the tokens are stored', async () => {
    const tokens = [
      token('t1', 'product-a', 'position-1'),
      token('t2', 'product-a', 'position-1'),
      token('t3', 'product-b', 'position-2'),
    ];
    await warehousing.createTokens(tokens);

    assert.deepEqual(
      emitted.map(({ token }) => token),
      tokens,
    );
    assert.deepEqual(await Promise.all(emitted.map(({ stored }) => stored)), [1, 1, 1]);
  });

  it('emits nothing when the insert fails', async () => {
    await warehousing.createTokens([token('t1', 'product-a', 'position-1')]);

    await assert.rejects(() => warehousing.createTokens([token('t1', 'product-a', 'position-1')]), {
      code: 11000,
    });
    assert.equal(emitted.length, 1);
  });
});

describe('token reservations', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;
  let warehousing: WarehousingModule;

  const reserve = (orderId: string, quantity: number, supply: number | null = 50, options = {}) =>
    warehousing.reserveTokens({ productId: 'event', orderId, quantity, supply, ...options });
  const reservationsOf = async (productId = 'event') =>
    (await db.collection<TokenReservations>('token_reservations').findOne({ _id: productId }))
      ?.reservations ?? [];
  const expire = (orderId: string) =>
    db
      .collection<TokenReservations>('token_reservations')
      .updateOne(
        { 'reservations.orderId': orderId },
        { $set: { 'reservations.$.expires': new Date(Date.now() - 1000) } },
      );

  before(async () => {
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server.getUri());
    db = client.db('token-reservations-test');
    warehousing = await configureWarehousingModule({ db, migrationRepository: undefined as any });
  });

  beforeEach(async () => {
    await db.collection('token_reservations').deleteMany({});
  });

  after(async () => {
    warehousingSettings.configureSettings();
    await client?.close();
    await server?.stop();
  });

  it('1000 concurrent carts reserve exactly the supply, without a supply all of them', async () => {
    const carts = Array.from({ length: 1000 }, (_, index) => `cart-${index}`);
    const limited = await Promise.all(carts.map((orderId) => reserve(orderId, 1)));
    assert.equal(limited.filter((available) => available! >= 1).length, 50);
    assert.equal(await warehousing.countReservedTokens('event'), 50);
    assert.equal(await warehousing.countAvailableTokens({ productId: 'event', supply: 50 }), 0);

    const unlimited = await Promise.all(
      carts.map((orderId) =>
        warehousing.reserveTokens({ productId: 'open-air', orderId, quantity: 1, supply: null }),
      ),
    );
    assert.ok(unlimited.every((available) => available === null));
    assert.equal(await warehousing.countReservedTokens('open-air'), 1000);
  });

  it('a failed increase keeps the reservation, a decrease always succeeds', async () => {
    assert.equal(await reserve('a', 2, 3), 3);
    assert.equal(await reserve('b', 1, 3), 1);
    assert.equal(await reserve('a', 3, 3), 2);
    assert.deepEqual(
      (await reservationsOf()).map(({ orderId, quantity }) => [orderId, quantity]),
      [
        ['a', 2],
        ['b', 1],
      ],
    );
    assert.equal(await reserve('a', 1, 1), 0, 'decreases below the new supply as well');
    assert.equal(await warehousing.countReservedTokens('event'), 2);
  });

  it('a reservation keeps its expiry, renews at checkout and lasts once the order is placed', async () => {
    await reserve('cart', 1);
    const [{ expires }] = await reservationsOf();
    assert.ok(expires!.getTime() > Date.now() + 9 * 60_000);
    await reserve('cart', 2);
    assert.deepEqual((await reservationsOf())[0].expires, expires);
    await reserve('cart', 2, 50, { renew: true });
    assert.ok((await reservationsOf())[0].expires! >= expires!);
    await reserve('cart', 2, 50, { expires: null });
    assert.equal((await reservationsOf())[0].expires, null);

    await reserve('expiring', 48, 50);
    await expire('expiring');
    assert.equal(await warehousing.countReservedTokens('event'), 2);
    assert.equal(await reserve('other', 48), 48, 'an expired reservation frees its units');
  });

  it('selling moves a reservation into sold, restocking puts units back', async () => {
    await reserve('order', 2);
    await warehousing.sellTokens({ productId: 'event', orderId: 'order', quantity: 2 });
    assert.deepEqual(await reservationsOf(), []);
    assert.equal(await warehousing.countReservedTokens('event'), 2);
    await expire('order');
    assert.equal(await warehousing.countReservedTokens('event'), 2, 'sold units never expire');
    await warehousing.restockTokens({ productId: 'event', quantity: 1 });
    assert.equal(await warehousing.countAvailableTokens({ productId: 'event', supply: 50 }), 49);
  });

  it('releasing trims to what the cart still holds, a transfer merges carts', async () => {
    await reserve('guest', 3);
    await warehousing.reserveTokens({ productId: 'other', orderId: 'guest', quantity: 1, supply: 5 });
    await warehousing.releaseTokenReservations('guest', { event: 2, other: 4 });
    assert.equal(await warehousing.countReservedTokens('event'), 2);
    assert.equal(await warehousing.countReservedTokens('other'), 1);

    await reserve('user', 1);
    await warehousing.transferTokenReservations('guest', 'user');
    assert.deepEqual(
      (await reservationsOf()).map(({ orderId, quantity }) => [orderId, quantity]),
      [['user', 3]],
    );
    await warehousing.releaseTokenReservations('user');
    assert.equal(await warehousing.countReservedTokens('event'), 0);
  });

  it('protected units are withheld from every order but the exempted one', async () => {
    warehousingSettings.configureSettings({
      getProtectedQuantity: ({ orderId }) => (orderId === 'waitlist' ? 0 : 2),
    });
    try {
      assert.equal(await reserve('cart', 4, 5), 3);
      assert.equal(await reserve('cart', 3, 5), 3);
      assert.equal(await reserve('waitlist', 2, 5), 2);
      assert.equal(await warehousing.countAvailableTokens({ productId: 'event', supply: 5 }), 0);
    } finally {
      warehousingSettings.configureSettings();
    }
  });
});
