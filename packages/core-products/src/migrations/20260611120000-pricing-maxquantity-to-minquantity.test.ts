import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Migration, MigrationRepository } from '@unchainedshop/mongodb';
import migrateCommercePricingToMinQuantity from './20260611120000-pricing-maxquantity-to-minquantity.ts';

describe('pricing minQuantity migration', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;

  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server!.getUri());
    db = client.db('products-pricing-min-quantity-migration');
  });

  after(async () => {
    await db.dropDatabase();
    await client.close();
    await server?.stop();
  });

  it('converts 4.x maxQuantity tiers and keeps the tiers of a product with a minQuantity', async () => {
    const price = { currencyCode: 'CHF', countryCode: 'CH' };
    const products = db.collection<{ _id: string; commerce: { pricing: object[] } }>('products');
    await products.insertMany([
      {
        _id: 'legacy',
        commerce: {
          pricing: [
            { ...price, amount: 90 },
            { ...price, amount: 100, maxQuantity: 9 },
          ],
        },
      },
      {
        _id: 'imported',
        commerce: {
          pricing: [
            { ...price, amount: 100 },
            { ...price, amount: 90, minQuantity: 10 },
          ],
        },
      },
    ]);
    let migration: Migration | undefined;
    migrateCommercePricingToMinQuantity({
      db,
      register: (m: Migration) => (migration = m),
    } as MigrationRepository);

    await migration!.up({ logger: console, unchainedAPI: undefined });

    assert.deepEqual((await products.findOne({ _id: 'legacy' }))?.commerce.pricing, [
      { ...price, amount: 100, minQuantity: 0 },
      { ...price, amount: 90, minQuantity: 10 },
    ]);
    assert.deepEqual((await products.findOne({ _id: 'imported' }))?.commerce.pricing, [
      { ...price, amount: 100 },
      { ...price, amount: 90, minQuantity: 10 },
    ]);
  });
});
