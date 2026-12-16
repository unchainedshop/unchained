import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MongoClient, type Db } from 'mongodb';
import { Readable } from 'node:stream';
import { buffer, text } from 'node:stream/consumers';
import { OrderStatus } from '@unchainedshop/core-orders';
import type { Migration } from '@unchainedshop/mongodb';
import ticketingModules from './module.ts';
import { RendererTypes, registerRenderer, renderers } from './template-registry.ts';

test('voucher usage counts checkout reservations of carts and the gross discount of placed orders', async () => {
  // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
  const server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
  const client = new MongoClient(process.env.MONGO_URL || server.getUri());
  try {
    await client.connect();
    const db = client.db('ticketing-usage');
    const passes = await ticketingModules.passes.configure({
      db,
      options: { discountCode: { generate: async () => 'code', verify: async () => null } },
    } as any);
    const order = (_id: string, status: OrderStatus | null, amount: number) => ({
      _id,
      status,
      currencyCode: 'CHF',
      calculation: [
        { category: 'ITEMS', amount: 10000 },
        { category: 'DISCOUNTS', discountId: `${_id}-discount`, amount: -amount },
        {
          category: 'TAXES',
          baseCategory: 'DISCOUNTS',
          discountId: `${_id}-discount`,
          amount: -Math.round(amount * 0.077),
        },
        { category: 'DISCOUNTS', discountId: 'other', amount: -500 },
      ],
    });
    await db
      .collection<any>('orders')
      .insertMany([
        order('reserved-cart', null, 4000),
        order('released-cart', null, 4000),
        order('pending', OrderStatus.PENDING, 2500),
        order('confirmed', OrderStatus.CONFIRMED, 1000),
        order('rejected', OrderStatus.REJECTED, 9000),
      ]);
    await db.collection<any>('order_discounts').insertMany([
      {
        _id: 'reserved-cart-discount',
        orderId: 'reserved-cart',
        code: 'voucher',
        reservation: { checkoutAmount: 4000 },
      },
      {
        _id: 'released-cart-discount',
        orderId: 'released-cart',
        code: 'voucher',
        reservation: { checkoutAmount: 0 },
      },
      { _id: 'pending-discount', orderId: 'pending', code: 'voucher', reservation: {} },
      { _id: 'confirmed-discount', orderId: 'confirmed', code: 'voucher' },
      { _id: 'rejected-discount', orderId: 'rejected', code: 'voucher' },
      { _id: 'other', orderId: 'confirmed', code: 'other-voucher' },
      { _id: 'spare', code: 'voucher' },
    ]);
    assert.equal(await passes.discountCodeUsageBalance('voucher'), 4000 + (2500 + 193) + (1000 + 77));
    assert.equal(await passes.discountCodeUsageBalance('voucher', 'pending'), 4000 + (1000 + 77));
    assert.equal(await passes.discountCodeUsageBalance('unknown'), 0);
  } finally {
    await client.close();
    await server?.stop();
  }
});

describe('ticket serials, ticket counts and cached renders', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = new MongoClient(process.env.MONGO_URL || server.getUri());
    await client.connect();
  });
  after(async () => {
    await client?.close();
    await server?.stop();
  });

  const configure = async (name: string) => {
    const db = client.db(name);
    const passes = await ticketingModules.passes.configure({ db, options: {} } as any);
    return { db, passes };
  };

  const ticket = (_id: string, fields: Record<string, unknown> = {}) => ({
    _id,
    productId: 'event',
    quantity: 1,
    tokenSerialNumber: _id,
    orderPositionId: `${_id}-position`,
    meta: {},
    ...fields,
  });

  test('concurrent reservations get distinct, contiguous serials', async () => {
    const { passes } = await configure('serials-concurrent');
    const counts = [1, 3, 2, 1, 4, 1, 2, 5, 1, 1];
    const reservations = await Promise.all(
      counts.map((count) => passes.reserveTicketSerials('event', count)),
    );
    reservations.forEach((serials, index) => {
      assert.equal(serials.length, counts[index]);
      serials.forEach((serial, offset) => assert.equal(Number(serial), Number(serials[0]) + offset));
    });
    const all = reservations
      .flat()
      .map(Number)
      .sort((a, b) => a - b);
    assert.deepEqual(
      all,
      Array.from({ length: 21 }, (_, index) => index + 1),
    );
    assert.deepEqual(await passes.reserveTicketSerials('other-event', 2), ['1', '2']);
  });

  test('the serial counter continues after the highest numeric serial already issued', async () => {
    const { db, passes } = await configure('serials-seed');
    await db
      .collection<any>('token_surrogates')
      .insertMany([
        ticket('a', { tokenSerialNumber: '7' }),
        ticket('b', { tokenSerialNumber: '12' }),
        ticket('c', { tokenSerialNumber: 'VIP-1' }),
        ticket('d', { tokenSerialNumber: '99', productId: 'other-event' }),
      ]);
    assert.deepEqual(await passes.reserveTicketSerials('event', 2, { offset: 5 }), ['13', '14']);
    assert.deepEqual(await passes.reserveTicketSerials('event', 1), ['15']);
  });

  test('the offset seeds the numbering of a product only once', async () => {
    const { passes } = await configure('serials-offset');
    assert.deepEqual(await passes.reserveTicketSerials('event', 2, { offset: 1000 }), ['1001', '1002']);
    assert.deepEqual(await passes.reserveTicketSerials('event', 1, { offset: 5000 }), ['1003']);
    assert.deepEqual(await passes.reserveTicketSerials('zero-based', 2, { offset: -1 }), ['0', '1']);
    assert.deepEqual(await passes.reserveTicketSerials('empty', 0), []);
    assert.deepEqual(await passes.reserveTicketSerials('empty', 1), ['1']);
  });

  test('issued tickets are counted in units, optionally without the cancelled ones', async () => {
    const { db, passes } = await configure('ticket-counts');
    await db
      .collection<any>('token_surrogates')
      .insertMany([
        ticket('a'),
        ticket('b', { quantity: 3, invalidatedDate: new Date() }),
        ticket('c', { quantity: 2, invalidatedDate: new Date(), meta: { cancelled: true } }),
        ticket('d', { meta: { cancelled: false } }),
        ticket('e', { quantity: 5, productId: 'other-event' }),
      ]);
    assert.equal(await passes.countIssuedTickets('event'), 7);
    assert.equal(await passes.countIssuedTickets('event', { skipCancelled: true }), 5);
    assert.equal(await passes.countIssuedTickets('unknown'), 0);
    const { tickets, active, redeemed, cancelled } = await passes.ticketAdmissions('event');
    assert.deepEqual(
      { tickets, active, redeemed, cancelled },
      { tickets: 4, active: 5, redeemed: 3, cancelled: 2 },
    );
  });

  test('the roster search matches buyer display names and attendee names', async () => {
    const { db, passes } = await configure('ticket-attendee-search');
    await db.collection<any>('users').insertMany([
      { _id: 'a', profile: { displayName: 'Alex Example' } },
      { _id: 'b', profile: { displayName: 'Bea Beispiel' } },
    ]);
    await db
      .collection<any>('token_surrogates')
      .insertMany([
        ticket('one', { userId: 'a' }),
        ticket('two', { userId: 'b' }),
        ticket('three', { userId: 'b', meta: { attendeeName: 'Alex Example' } }),
      ]);
    const page = await passes.findAttendees(['event'], 'Alex', 10, 0);
    assert.deepEqual(
      page.tickets.map(({ _id }) => _id),
      ['one', 'three'],
    );
  });

  test('cancelling a ticket records when it was cancelled', async () => {
    const { db, passes } = await configure('ticket-cancel');
    await db.collection<any>('token_surrogates').insertOne(ticket('a', { meta: { orderId: 'order' } }));
    const before = Date.now();
    const cancelled = await passes.cancelTicket('a');
    assert.equal(cancelled?.meta.cancelled, true);
    assert.equal(cancelled?.meta.orderId, 'order');
    assert.ok(cancelled?.meta.cancelledDate instanceof Date);
    assert.ok(cancelled!.meta.cancelledDate.getTime() >= before);
    assert.equal(await passes.cancelTicket('a'), null, 'cancelled once');
    assert.equal(await passes.cancelTicket('unknown'), null);
  });

  test('a cancellation limited to valid tickets leaves redeemed and cancelled ones alone', async () => {
    const { db, passes } = await configure('ticket-cancel-valid');
    const redeemedAt = new Date('2026-09-01T18:00:00Z');
    const cancelledAt = new Date('2026-09-01T12:00:00Z');
    const tokens = db.collection<any>('token_surrogates');
    await tokens.insertMany([
      ticket('valid'),
      ticket('redeemed', { invalidatedDate: redeemedAt }),
      ticket('cancelled', { meta: { cancelled: true, cancelledDate: cancelledAt } }),
    ]);
    assert.equal((await passes.cancelTicket('valid', { onlyValid: true }))?.meta.cancelled, true);
    assert.equal(await passes.cancelTicket('redeemed', { onlyValid: true }), null);
    assert.equal(await passes.cancelTicket('cancelled', { onlyValid: true }), null);
    assert.deepEqual((await tokens.findOne({ _id: 'redeemed' }))?.meta, {});
    assert.deepEqual((await tokens.findOne({ _id: 'cancelled' }))?.meta.cancelledDate, cancelledAt);
    // Without the limit a redeemed ticket is still cancelled, as an event cancellation needs it.
    assert.equal((await passes.cancelTicket('redeemed'))?.meta.cancelled, true);
  });

  const withRenderers = async (rendered: string[], run: () => Promise<void>) => {
    const registered = new Map(renderers);
    registerRenderer(RendererTypes.APPLE_WALLET, async (token) => {
      rendered.push(`apple:${token._id}`);
      const version = rendered.length;
      return {
        serialNumber: `serial-${token._id}`,
        passTypeIdentifier: 'pass.test',
        asBuffer: async () => Buffer.from(`${token._id}@${version}`),
        asURL: async () => '',
      };
    });
    registerRenderer(RendererTypes.GOOGLE_WALLET, async (token) => {
      rendered.push(`google:${token._id}`);
      return `https://pay.google.com/gp/v/save/${token._id}@${rendered.length}`;
    });
    registerRenderer(RendererTypes.ORDER_PDF, async ({ orderId, variant }) => {
      rendered.push(`pdf:${orderId}:${variant ?? ''}`);
      return Readable.from([Buffer.from(`${orderId}@${rendered.length}`)]);
    });
    try {
      await run();
    } finally {
      renderers.clear();
      for (const [type, renderer] of registered) renderers.set(type, renderer);
    }
  };

  const createAPI = (db: Db) => {
    const files = db.collection<any>('media_objects');
    const tokens = db.collection<any>('token_surrogates');
    const contents = new Map<string, Buffer>();
    const work: any[] = [];
    const unchainedAPI = {
      modules: {
        products: {
          findProduct: async ({ productId }) =>
            db.collection<any>('products').findOne({ _id: productId }),
          findProducts: async () => [],
        },
        warehousing: {
          buildAccessKeyFromToken: async (token) => `key:${token.userId}`,
          findToken: async ({ tokenId }) => tokens.findOne({ _id: tokenId }),
          findTokens: async (selector, options) => tokens.find(selector, options).toArray(),
        },
        orders: {
          findOrder: async ({ orderId }) => db.collection<any>('orders').findOne({ _id: orderId }),
          positions: {
            findOrderPositions: async ({ orderId }) =>
              db.collection<any>('order_positions').find({ orderId }).toArray(),
          },
        },
        worker: { addWork: async (data) => work.push(data) },
      },
      services: {
        files: {
          uploadFileFromStream: async ({ directoryName, rawFile, meta }) => {
            const { createReadStream } = await rawFile;
            const file = { _id: randomUUID(), path: directoryName, meta, created: new Date() };
            contents.set(file._id, await buffer(createReadStream()));
            await files.insertOne(file);
            return file;
          },
          createDownloadStream: async ({ fileId }) =>
            contents.has(fileId) ? Readable.from([contents.get(fileId)]) : null,
          removeFiles: async ({ fileIds }) => files.deleteMany({ _id: { $in: fileIds } }),
        },
      },
    } as any;
    return { unchainedAPI, files, tokens, work };
  };

  test('an Apple pass renders once per ticket version, and voiding it is announced without rendering', async () => {
    const { db, passes } = await configure('apple-passes');
    const { unchainedAPI, files, tokens, work } = createAPI(db);
    const records = db.collection<any>('ticket_wallet_passes');
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    await tokens.insertMany([ticket('a', { userId: 'buyer' }), ticket('no-pass')]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const load = async (options = {}) => {
        const { pass, lastModified } = await passes.loadAppleWalletPass(
          (await tokens.findOne({ _id: 'a' }))!,
          unchainedAPI,
          options,
        );
        return { content: pass && (await text(pass)), lastModified };
      };
      assert.equal((await load()).content, 'a@1');
      assert.equal((await load()).content, 'a@1');
      assert.deepEqual(rendered, ['apple:a']);
      assert.equal(
        await passes.registerDeviceForAppleWalletPass('pass.test', 'serial-a', {
          deviceLibraryIdentifier: 'device',
          pushToken: 'push',
        }),
        true,
      );

      const beforeRedemption = new Date();
      await tokens.updateOne({ _id: 'a' }, { $set: { invalidatedDate: new Date() } });
      await passes.requestWalletPassRefresh(unchainedAPI.modules, 'a');
      await passes.requestWalletPassRefresh(unchainedAPI.modules, 'no-pass');
      assert.deepEqual(work, [{ type: 'REFRESH_WALLET_PASSES', input: { tokenId: 'a' } }]);
      await passes.refreshWalletPasses(unchainedAPI, 'a');
      assert.deepEqual(rendered, ['apple:a']);
      const walletPass = await passes.findAppleWalletPass('pass.test', 'serial-a');
      assert.equal(walletPass?.voided, true);
      assert.ok(walletPass!.updated >= beforeRedemption);
      const updated = await passes.findUpdatedAppleWalletPasses('pass.test', 'device', beforeRedemption);
      assert.deepEqual(
        updated.map(({ serialNumber }) => serialNumber),
        ['serial-a'],
      );

      const unchanged = await load({ walletPass, ifModifiedSince: walletPass!.updated });
      assert.equal(unchanged.content, undefined);
      assert.equal(
        unchanged.lastModified?.getTime(),
        Math.floor(walletPass!.updated.getTime() / 1000) * 1000,
      );
      assert.equal((await load({ walletPass })).content, 'a@2');
      assert.deepEqual(rendered, ['apple:a', 'apple:a']);
      assert.equal(await files.countDocuments({ 'meta.cacheKey': 'a' }), 1);
      assert.equal(await records.countDocuments(), 1);
    });
  });

  test('the reconcile voids the passes of redeemed tickets, and a new rendererVersion renders again', async () => {
    const { db, passes } = await configure('wallet-pass-reconcile');
    const { unchainedAPI, tokens } = createAPI(db);
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    await tokens.insertMany([ticket('a'), ticket('b')]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      for (const tokenId of ['a', 'b']) {
        const token = (await tokens.findOne({ _id: tokenId }))!;
        await passes.loadAppleWalletPass(token, unchainedAPI);
        await passes.loadGoogleWalletPass(token, unchainedAPI);
      }
      await tokens.updateOne({ _id: 'b' }, { $set: { invalidatedDate: new Date() } });
      await passes.refreshWalletPasses(unchainedAPI);
      assert.deepEqual(rendered, ['apple:a', 'google:a', 'apple:b', 'google:b', 'google:b']);
      const voided = await db
        .collection<any>('ticket_wallet_passes')
        .find({ voided: true }, { sort: { type: 1 } })
        .toArray();
      assert.deepEqual(
        voided.map(({ tokenId, type }) => `${type}:${tokenId}`),
        ['apple-wallet:b', 'google-wallet:b'],
      );

      const redesigned = await ticketingModules.passes.configure({
        db,
        options: { rendererVersion: '2' },
      } as any);
      await redesigned.loadAppleWalletPass((await tokens.findOne({ _id: 'a' }))!, unchainedAPI);
      assert.equal(rendered.at(-1), 'apple:a');
      assert.equal(rendered.length, 6);
    });
  });

  test('the Google Wallet link is cached until its ticket changes', async () => {
    const { db, passes } = await configure('google-passes');
    const { unchainedAPI, tokens } = createAPI(db);
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    await tokens.insertOne(ticket('g', { userId: 'buyer' }));
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const load = async () =>
        passes.loadGoogleWalletPass((await tokens.findOne({ _id: 'g' }))!, unchainedAPI);
      const link = await load();
      assert.equal(await load(), link);
      await tokens.updateOne({ _id: 'g' }, { $set: { userId: 'new-owner' } });
      const transferredLink = await load();
      assert.notEqual(transferredLink, link);
      assert.equal(await load(), transferredLink);
      assert.deepEqual(rendered, ['google:g', 'google:g']);

      registerRenderer(RendererTypes.GOOGLE_WALLET, async () => 'javascript:alert(1)');
      await tokens.updateOne({ _id: 'g' }, { $set: { 'meta.attendeeName': 'Ada' } });
      await assert.rejects(load(), /unsupported link/);
    });
  });

  test('the tickets PDF of an order is cached per variant until one of its tickets changes', async () => {
    const { db, passes } = await configure('tickets-pdf');
    const { unchainedAPI, tokens } = createAPI(db);
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    await db.collection<any>('orders').insertOne({ _id: 'order', updated: new Date() });
    await db.collection<any>('order_positions').insertMany([
      { _id: 'a-position', orderId: 'order' },
      { _id: 'b-position', orderId: 'order' },
    ]);
    await tokens.insertMany([ticket('a'), ticket('b')]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const print = async (variant?: string) =>
        text(await passes.loadTicketsPdf({ orderId: 'order', variant }, unchainedAPI));
      assert.equal(await print(), 'order@1');
      assert.equal(await print(), 'order@1');
      assert.equal(await print('receipt'), 'order@2');
      await tokens.updateOne({ _id: 'b' }, { $set: { invalidatedDate: new Date() } });
      assert.equal(await print(), 'order@3');
      assert.equal(await print(), 'order@3');
      assert.deepEqual(rendered, ['pdf:order:', 'pdf:order:receipt', 'pdf:order:']);
    });
  });

  test('the migration keeps the device registrations of Apple pass files', async () => {
    const db = client.db('wallet-pass-migration');
    const migrations = new Map<number, Migration>();
    const passes = await ticketingModules.passes.configure({
      db,
      migrationRepository: {
        db,
        migrations,
        register: (migration) => migrations.set(migration.id, migration),
        allMigrations: () => [...migrations.values()],
      },
      options: {},
    } as any);
    const { unchainedAPI, files, tokens } = createAPI(db);
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    await tokens.insertOne(ticket('m', { invalidatedDate: new Date() }));
    const registration = { deviceLibraryIdentifier: 'device', pushToken: 'push' };
    await files.insertOne({
      _id: 'pass-file',
      path: 'apple-wallet-passes',
      created: new Date('2026-12-01T10:00:00Z'),
      updated: new Date('2026-12-02T10:00:00Z'),
      meta: {
        rawData: ticket('m'),
        passTypeIdentifier: 'pass.test',
        serialNumber: 'serial-m',
        registrations: [registration],
      },
    });
    const migrate = () =>
      migrations.get(20261216170000)!.up({ logger: undefined, unchainedAPI: undefined } as any);
    await migrate();
    await migrate();

    const walletPass = await passes.findAppleWalletPass('pass.test', 'serial-m');
    assert.equal(walletPass?.tokenId, 'm');
    assert.equal(walletPass?.voided, false);
    assert.equal(walletPass?.fingerprint, null);
    assert.deepEqual(walletPass?.updated, new Date('2026-12-02T10:00:00Z'));
    assert.deepEqual(walletPass?.registrations, [registration]);
    assert.deepEqual((await files.findOne({ _id: 'pass-file' }))?.meta, {
      cacheKey: 'm',
      fingerprint: null,
    });

    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      await passes.refreshWalletPasses(unchainedAPI);
      assert.deepEqual(rendered, []);
      assert.equal((await passes.findAppleWalletPass('pass.test', 'serial-m'))?.voided, true);
      const { pass } = await passes.loadAppleWalletPass(
        (await tokens.findOne({ _id: 'm' }))!,
        unchainedAPI,
      );
      assert.equal(await text(pass!), 'm@1');
      assert.deepEqual(
        (await files.find({ 'meta.cacheKey': 'm' }).toArray()).map(({ _id }) => _id === 'pass-file'),
        [false],
      );
    });
  });
});
