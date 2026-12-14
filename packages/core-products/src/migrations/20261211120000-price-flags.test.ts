import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Migration, MigrationRepository } from '@unchainedshop/mongodb';
import migratePriceFlags from './20261211120000-price-flags.ts';

describe('price flags migration', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;

  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server!.getUri());
    db = client.db('products-price-flags-migration');
  });

  after(async () => {
    await db.dropDatabase();
    await client.close();
    await server?.stop();
  });

  it('stores false for a missing or null price flag and keeps the booleans', async () => {
    const price = { amount: 100, currencyCode: 'CHF', countryCode: 'CH' };
    const products = db.collection<{ _id: string; commerce?: { pricing: object[] } }>('products');
    await products.insertMany([
      {
        _id: 'prices',
        commerce: {
          pricing: [
            price,
            { ...price, isTaxable: true },
            { ...price, isTaxable: null, isNetPrice: true },
            { ...price, isTaxable: true, isNetPrice: false },
          ],
        },
      },
      { _id: 'no-prices' },
    ]);
    let migration: Migration | undefined;
    migratePriceFlags({ db, register: (m: Migration) => (migration = m) } as MigrationRepository);

    await migration!.up({ logger: console, unchainedAPI: undefined });

    const migrated = await products.findOne({ _id: 'prices' });
    assert.deepEqual(
      migrated?.commerce?.pricing.map(({ isTaxable, isNetPrice }: any) => [isTaxable, isNetPrice]),
      [
        [false, false],
        [true, false],
        [false, true],
        [true, false],
      ],
    );
    assert.deepEqual(await products.findOne({ _id: 'no-prices' }), { _id: 'no-prices' });
  });
});
