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

  it('transfers a token once from the holder it was read with, and never an invalidated one', async () => {
    const ticket = { ...token('ticket', 'event', 'line'), meta: { orderId: 'order' } };
    await warehousing.createTokens([ticket]);
    const transfers = await Promise.all(
      ['one', 'two'].map((userId) =>
        warehousing.transferToken(ticket, userId, { attendeeName: userId }),
      ),
    );
    const [transferred, ...others] = transfers.filter((result) => result !== null);
    assert.equal(others.length, 0);
    assert.deepEqual(transferred.meta, { orderId: 'order', attendeeName: transferred.userId });
    assert.equal(transferred.ownershipVersion, 1);
    await warehousing.invalidateToken(ticket._id);
    assert.equal(await warehousing.transferToken(transferred, 'three', {}), null);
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

  it('bumps the ownership version only when the user or wallet changes', async () => {
    const tokenId = 'ticket';
    await warehousing.createTokens([token(tokenId, 'event', 'line')]);
    const report = (userId: string) => warehousing.updateTokenOwnership({ tokenId, userId });
    assert.equal((await report('buyer'))?.ownershipVersion, undefined);
    assert.equal((await report('friend'))?.ownershipVersion, 1);
    assert.equal((await report('friend'))?.ownershipVersion, 1);
    assert.equal((await report('buyer'))?.ownershipVersion, 2);
    const wallet = { tokenId, walletAddress: 'wallet' };
    assert.equal((await warehousing.updateTokenOwnership(wallet))?.ownershipVersion, 3);
    assert.equal((await warehousing.updateTokenOwnership(wallet))?.ownershipVersion, 3);
  });
});

describe('token reservations', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;
  let warehousing: WarehousingModule;
  const migrations: { up: () => Promise<void> }[] = [];

  const reserve = (orderId: string, quantity: number, supply: number | null = 50, options = {}) =>
    warehousing.reserveTokens({ productId: 'event', orderId, quantity, supply, ...options });
  const stockOf = async (productId = 'event') =>
    db.collection<TokenReservations>('token_reservations').findOne({ _id: productId });
  const reservationsOf = async (productId = 'event') => (await stockOf(productId))?.reservations ?? [];
  const age = (orderId: string, field: 'expires' | 'updated', minutes: number) =>
    db
      .collection<TokenReservations>('token_reservations')
      .updateMany(
        { 'reservations.orderId': orderId },
        { $set: { [`reservations.$.${field}`]: new Date(Date.now() - minutes * 60000) } },
      );
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60000);

  before(async () => {
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server.getUri());
    db = client.db('token-reservations-test');
    warehousing = await configureWarehousingModule({
      db,
      migrationRepository: { db, register: (migration: any) => migrations.push(migration) } as any,
    });
  });

  beforeEach(async () => {
    await Promise.all(
      ['token_reservations', 'token_surrogates', 'orders', 'order_positions', 'products'].map((name) =>
        db.collection(name).deleteMany({}),
      ),
    );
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
    const [{ expires, updated }] = await reservationsOf();
    assert.ok(expires!.getTime() > Date.now() + 9 * 60_000);
    assert.ok(updated instanceof Date);
    await reserve('cart', 2);
    assert.deepEqual((await reservationsOf())[0].expires, expires);
    await reserve('cart', 2, 50, { expires: inMinutes(30) });
    assert.ok((await reservationsOf())[0].expires! > inMinutes(29));
    await reserve('cart', 2, 50, { expires: null });
    assert.equal((await reservationsOf())[0].expires, null);

    await reserve('expiring', 48, 50);
    await age('expiring', 'expires', 1);
    assert.equal(await warehousing.countReservedTokens('event'), 2);
    assert.equal(await reserve('other', 48), 48, 'an expired reservation frees its units');
  });

  it('the supply stored by setTokenSupply caps reservations, together with the product supply', async () => {
    await reserve('a', 3, 10);
    assert.equal(await warehousing.setTokenSupply('event', 2), false, 'below the reserved units');
    assert.equal((await stockOf())?.supply, undefined);
    assert.equal(await warehousing.setTokenSupply('event', 4), true);
    assert.equal(await reserve('b', 2, 10), 1, 'a stale product supply cannot exceed the stored one');
    assert.equal(await warehousing.countAvailableTokens({ productId: 'event', supply: 10 }), 1);
    assert.equal(await reserve('b', 1, 3), 0, 'nor can the stored one exceed the product supply');
    assert.equal(await warehousing.setTokenSupply('event', null), true);
    assert.equal((await stockOf())?.supply, null);
    assert.equal(await reserve('b', 5, null), null);
  });

  it('a supply of 0 is sold out and -1 has no limit, stored or not', async () => {
    assert.equal(await reserve('a', 1, 0), 0);
    assert.deepEqual(await reservationsOf(), []);
    assert.equal(await warehousing.countAvailableTokens({ productId: 'event', supply: 0 }), 0);
    assert.equal(await reserve('a', 5, -1), null);
    assert.equal(await warehousing.setTokenSupply('event', 0), false, 'below the reserved units');
    await reserve('a', 0, -1);
    assert.equal(await warehousing.setTokenSupply('event', 0), true);
    assert.equal(await reserve('b', 1, -1), 0);
    assert.equal(await warehousing.setTokenSupply('event', -1), true);
    assert.equal((await stockOf())?.supply, null);
  });

  it('selling moves a reservation into sold once, restocking puts units back', async () => {
    await reserve('order', 2, 50, { expires: null });
    await warehousing.sellTokens({ productId: 'event', orderId: 'order' });
    await warehousing.sellTokens({ productId: 'event', orderId: 'order' });
    assert.deepEqual(await reservationsOf(), []);
    assert.equal((await stockOf())?.sold, 2);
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

  it('never-expiring reservations are found, and only old ones expire again', async () => {
    await reserve('placed', 1, 50, { expires: null });
    await reserve('crashed', 2, 50, { expires: null });
    await reserve('cart', 1);
    await age('crashed', 'updated', 5);
    assert.deepEqual(
      (await warehousing.findTokenReservations({ expires: null }))
        .map(({ orderId, productId, quantity }) => [orderId, productId, quantity])
        .toSorted(),
      [
        ['crashed', 'event', 2],
        ['placed', 'event', 1],
      ],
    );
    const unchangedSince = new Date(Date.now() - 60_000);
    await warehousing.expireTokenReservations('placed', { unchangedSince });
    await warehousing.expireTokenReservations('crashed', { unchangedSince });
    assert.deepEqual(
      (await warehousing.findTokenReservations({ expires: null })).map(({ orderId }) => orderId),
      ['placed'],
      'a reservation that just stopped expiring belongs to a checkout in progress',
    );
    assert.equal((await warehousing.findTokenReservations({ orderId: 'cart' })).length, 1);
  });

  it('protected units are withheld from every order but the exempted one', async () => {
    assert.equal(await reserve('cart', 4, 5, { protectedQuantity: 2 }), 3);
    assert.equal(await reserve('cart', 3, 5, { protectedQuantity: 2 }), 3);
    assert.equal(await reserve('waitlist', 2, 5), 2);
    assert.equal(
      await warehousing.countAvailableTokens({ productId: 'event', supply: 5, protectedQuantity: 2 }),
      0,
    );
  });

  it('the migration counts sold tokens and reserves the tokens of pending orders', async () => {
    await db.collection<any>('token_surrogates').insertMany([
      { _id: 't1', productId: 'event', quantity: 2, meta: {} },
      { _id: 't2', productId: 'event', quantity: 1, meta: { cancelled: true } },
      { _id: 't3', productId: 'nft', quantity: 5 },
    ]);
    await db.collection<any>('products').insertMany([
      { _id: 'event', type: 'TOKENIZED_PRODUCT' },
      { _id: 'shirt', type: 'SIMPLE_PRODUCT' },
    ]);
    await db.collection<any>('orders').insertMany([
      { _id: 'pending', status: 'PENDING' },
      { _id: 'confirmed', status: 'CONFIRMED' },
    ]);
    await db.collection<any>('order_positions').insertMany([
      { _id: 'p1', orderId: 'pending', productId: 'event', quantity: 1 },
      { _id: 'p2', orderId: 'pending', productId: 'event', quantity: 2 },
      { _id: 'p3', orderId: 'pending', productId: 'shirt', quantity: 1 },
      { _id: 'p4', orderId: 'confirmed', productId: 'event', quantity: 2 },
    ]);
    const [migration] = migrations;
    await migration.up();
    assert.equal((await stockOf('nft'))?.sold, 5);
    const event = await stockOf('event');
    assert.equal(event?.sold, 2);
    assert.deepEqual(
      event?.reservations.map(({ orderId, quantity, expires }) => [orderId, quantity, expires]),
      [['pending', 3, null]],
    );
    assert.equal(await stockOf('shirt'), null);
  });
});
