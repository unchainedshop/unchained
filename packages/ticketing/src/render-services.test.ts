import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { buffer, text } from 'node:stream/consumers';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import type { Migration } from '@unchainedshop/mongodb';
import ticketingModules from './module.ts';
import renderServices from './render-services.ts';
import { RendererTypes, registerRenderer, renderers } from './template-registry.ts';

const {
  loadTicketsPdf,
  loadAppleWalletPass,
  loadGoogleWalletPass,
  refreshWalletPasses,
  requestWalletPassRefresh,
} = renderServices.ticketing;

describe('cached ticket renders and saved wallet passes', () => {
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

  const ticket = (_id: string, fields: Record<string, unknown> = {}) => ({
    _id,
    productId: 'event',
    quantity: 1,
    tokenSerialNumber: _id,
    orderPositionId: `${_id}-position`,
    meta: {},
    ...fields,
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

  const createAPI = async (name: string, migrationRepository?: object) => {
    const db = client.db(name);
    const passes = await ticketingModules.passes.configure({
      db,
      migrationRepository,
      options: {},
    } as any);
    const files = db.collection<any>('media_objects');
    const tokens = db.collection<any>('token_surrogates');
    const contents = new Map<string, Buffer>();
    const work: any[] = [];
    const unchainedAPI = {
      modules: {
        passes,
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
          uploadFileFromStream: async ({ directoryName, rawFile }) => {
            const { createReadStream } = await rawFile;
            const file = { _id: randomUUID(), path: directoryName, created: new Date() };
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
    await db.collection<any>('products').insertOne({ _id: 'event', updated: new Date() });
    return { db, passes, unchainedAPI, modules: unchainedAPI.modules, files, tokens, work };
  };

  test('an Apple pass renders once per ticket version, and voiding it is announced without rendering', async () => {
    const { db, passes, unchainedAPI, modules, files, tokens, work } = await createAPI('apple-passes');
    await tokens.insertMany([ticket('a', { userId: 'buyer' }), ticket('no-pass')]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const load = async (options = {}) => {
        const token = (await tokens.findOne({ _id: 'a' }))!;
        const { pass, lastModified } = await loadAppleWalletPass.call(
          modules,
          { token, ...options },
          unchainedAPI,
        );
        return { content: pass && (await text(pass)), lastModified };
      };
      assert.equal((await load()).content, 'a@1');
      assert.equal((await load()).content, 'a@1');
      assert.deepEqual(rendered, ['apple:a']);
      const savedPass = await passes.findAppleWalletPass('pass.test', 'serial-a');
      assert.equal(
        await passes.registerDeviceForAppleWalletPass(savedPass!._id, {
          deviceLibraryIdentifier: 'device',
          pushToken: 'push',
        }),
        true,
      );

      const beforeRedemption = new Date();
      await tokens.updateOne({ _id: 'a' }, { $set: { invalidatedDate: new Date() } });
      await requestWalletPassRefresh.call(modules, 'a');
      await requestWalletPassRefresh.call(modules, 'no-pass');
      assert.deepEqual(work, [{ type: 'REFRESH_WALLET_PASSES', input: { tokenId: 'a' } }]);
      await refreshWalletPasses.call(modules, { tokenId: 'a' }, unchainedAPI);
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
      assert.equal(await files.countDocuments(), 1);
      assert.equal(await db.collection('ticket_wallet_passes').countDocuments(), 1);
    });
  });

  test('the Apple pass of a new holder drops the passes of earlier holders', async () => {
    const { passes, unchainedAPI, modules, tokens } = await createAPI('apple-pass-holders');
    await tokens.insertOne(ticket('h', { userId: 'buyer' }));
    await withRenderers([], async () => {
      registerRenderer(RendererTypes.APPLE_WALLET, async (token) => ({
        serialNumber: `h-${token.ownershipVersion ?? 0}`,
        passTypeIdentifier: 'pass.test',
        asBuffer: async () => Buffer.from(token.userId),
        asURL: async () => '',
      }));
      const load = async () =>
        loadAppleWalletPass.call(
          modules,
          { token: (await tokens.findOne({ _id: 'h' }))! },
          unchainedAPI,
        );
      await load();
      await tokens.updateOne(
        { _id: 'h' },
        { $set: { userId: 'friend' }, $inc: { ownershipVersion: 1 } },
      );
      await load();
      assert.equal(await passes.findAppleWalletPass('pass.test', 'h-0'), null);
      assert.equal((await passes.findAppleWalletPass('pass.test', 'h-1'))?.tokenId, 'h');
    });
  });

  test('the reconcile voids the passes of redeemed tickets, and a new rendererVersion renders again', async () => {
    const { db, unchainedAPI, modules, tokens } = await createAPI('wallet-pass-reconcile');
    await tokens.insertMany([ticket('a'), ticket('b')]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      for (const tokenId of ['a', 'b']) {
        const token = (await tokens.findOne({ _id: tokenId }))!;
        await loadAppleWalletPass.call(modules, { token }, unchainedAPI);
        await loadGoogleWalletPass.call(modules, { token }, unchainedAPI);
      }
      await tokens.updateOne({ _id: 'b' }, { $set: { invalidatedDate: new Date() } });
      await refreshWalletPasses.call(modules, {}, unchainedAPI);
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
      await loadAppleWalletPass.call(
        { ...modules, passes: redesigned },
        { token: (await tokens.findOne({ _id: 'a' }))! },
        unchainedAPI,
      );
      assert.equal(rendered.at(-1), 'apple:a');
      assert.equal(rendered.length, 6);
    });
  });

  test('the Google Wallet link is cached until its ticket changes', async () => {
    const { unchainedAPI, modules, tokens } = await createAPI('google-passes');
    await tokens.insertOne(ticket('g', { userId: 'buyer' }));
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const load = async () =>
        loadGoogleWalletPass.call(
          modules,
          { token: (await tokens.findOne({ _id: 'g' }))! },
          unchainedAPI,
        );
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

  test('the next render or the reconcile expires the Google object of an earlier holder', async () => {
    const { passes, unchainedAPI, modules, tokens } = await createAPI('google-pass-holders');
    await tokens.insertMany([ticket('x', { userId: 'buyer' }), ticket('y', { userId: 'buyer' })]);
    const replaced: unknown[] = [];
    await withRenderers([], async () => {
      registerRenderer(
        RendererTypes.GOOGLE_WALLET,
        async (token, _context, { replacedPassSerialNumber }) => {
          replaced.push([token._id, replacedPassSerialNumber]);
          return `https://pay.google.com/gp/v/save/${token._id}-${token.ownershipVersion ?? 0}`;
        },
      );
      const load = async (tokenId: string) =>
        loadGoogleWalletPass.call(
          modules,
          { token: (await tokens.findOne({ _id: tokenId }))! },
          unchainedAPI,
        );
      await load('x');
      await load('y');
      await tokens.updateMany({}, { $set: { userId: 'friend' }, $inc: { ownershipVersion: 1 } });
      await load('x');
      await refreshWalletPasses.call(modules, {}, unchainedAPI);
      await refreshWalletPasses.call(modules, {}, unchainedAPI);
      assert.deepEqual(replaced, [
        ['x', undefined],
        ['y', undefined],
        ['x', 'x'],
        ['y', 'y'],
      ]);
      assert.equal((await passes.findGoogleWalletPass('y'))?.serialNumber, 'y-1');
    });
  });

  test('the tickets PDF of an order is cached per variant until a ticket its buyer holds changes', async () => {
    const { db, unchainedAPI, modules, files, tokens } = await createAPI('tickets-pdf');
    await db.collection<any>('orders').insertOne({ _id: 'order', userId: 'buyer', updated: new Date() });
    await db.collection<any>('order_positions').insertMany([
      { _id: 'a-position', orderId: 'order' },
      { _id: 'b-position', orderId: 'order' },
    ]);
    await tokens.insertMany([ticket('a', { userId: 'buyer' }), ticket('b', { userId: 'buyer' })]);
    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      const print = async (variant?: string) =>
        text(await loadTicketsPdf.call(modules, { orderId: 'order', variant }, unchainedAPI));
      assert.equal(await print(), 'order@1');
      assert.equal(await print(), 'order@1');
      assert.equal(await print('receipt'), 'order@2');
      await tokens.updateOne({ _id: 'b' }, { $set: { invalidatedDate: new Date() } });
      assert.equal(await print(), 'order@3');
      assert.equal(await print(), 'order@3');
      await tokens.updateOne({ _id: 'a' }, { $set: { userId: 'friend' } });
      assert.equal(await print(), 'order@4');
      await tokens.updateOne({ _id: 'a' }, { $set: { invalidatedDate: new Date() } });
      assert.equal(await print(), 'order@4');
      assert.deepEqual(rendered, ['pdf:order:', 'pdf:order:receipt', 'pdf:order:', 'pdf:order:']);
      assert.equal(await files.countDocuments(), 2);
    });
  });

  test('the migration keeps the device registrations of Apple pass files', async () => {
    const migrations = new Map<number, Migration>();
    const { passes, unchainedAPI, modules, files, tokens } = await createAPI('wallet-pass-migration', {
      db: client.db('wallet-pass-migration'),
      migrations,
      register: (migration: Migration) => migrations.set(migration.id, migration),
      allMigrations: () => [...migrations.values()],
    });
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
    assert.deepEqual((await files.findOne({ _id: 'pass-file' }))?.meta, {});

    const rendered: string[] = [];
    await withRenderers(rendered, async () => {
      await refreshWalletPasses.call(modules, {}, unchainedAPI);
      assert.deepEqual(rendered, []);
      assert.equal((await passes.findAppleWalletPass('pass.test', 'serial-m'))?.voided, true);
      const { pass } = await loadAppleWalletPass.call(
        modules,
        { token: (await tokens.findOne({ _id: 'm' }))! },
        unchainedAPI,
      );
      assert.equal(await text(pass!), 'm@1');
      assert.deepEqual(
        (await files.find().toArray()).map(({ _id }) => _id === 'pass-file'),
        [false],
      );
    });
  });

  test('the migration gives Google records the ticket id as serial number', async () => {
    const migrations = new Map<number, Migration>();
    const { db } = await createAPI('google-pass-serial-migration', {
      db: client.db('google-pass-serial-migration'),
      migrations,
      register: (migration: Migration) => migrations.set(migration.id, migration),
      allMigrations: () => [...migrations.values()],
    });
    const records = db.collection<any>('ticket_wallet_passes');
    await records.insertMany([
      { _id: 'saved-before', tokenId: 'g', type: 'google-wallet', voided: false },
      { _id: 'saved-after', tokenId: 'h', type: 'google-wallet', voided: false, serialNumber: 'h-1' },
    ]);
    await migrations.get(20261229180000)!.up({ logger: undefined, unchainedAPI: undefined } as any);
    assert.deepEqual(
      (await records.find({}, { sort: { _id: 1 } }).toArray()).map(({ serialNumber }) => serialNumber),
      ['h-1', 'g'],
    );
  });
});
