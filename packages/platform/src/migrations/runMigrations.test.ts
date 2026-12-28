import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createMigrationRepository } from './migrationRepository.ts';
import { runMigrations } from './runMigrations.ts';

const v49MigrationIds = [
  20241218092300, 20241220123500, 20250502111800, 20250502113100, 20260625120000, 20260625120100,
  20260625120200, 20261104120100,
];
const v5MigrationIds = [20260611120000, 20260907120000, 20261125120000];

describe('runMigrations', () => {
  let server: MongoMemoryServer | undefined;
  let client: MongoClient;
  let db: Db;

  before(async () => {
    // Use MONGO_URL (npm test shares the run's MongoDB), else start a server of its own
    server = process.env.MONGO_URL ? undefined : await MongoMemoryServer.create();
    client = await MongoClient.connect(process.env.MONGO_URL || server!.getUri());
    db = client.db('platform-run-migrations');
  });

  after(async () => {
    await db.dropDatabase();
    await client.close();
    await server?.stop();
  });

  it('runs the v5 migrations a 4.9 database skipped because they are older than its newest', async () => {
    const LastMigration = db.collection<{ _id: number; category: string }>('last-migration');
    await LastMigration.insertMany(
      v49MigrationIds.map((_id) => ({
        _id,
        action: 'up',
        category: 'unchained',
        timestamp: new Date(),
      })),
    );
    const migrationRepository = createMigrationRepository(db);
    const ran: number[] = [];
    for (const id of [...v49MigrationIds, ...v5MigrationIds]) {
      migrationRepository.register({ id, name: `${id}`, up: async () => void ran.push(id) });
    }

    await runMigrations({
      migrationRepository,
      unchainedAPI: {} as any,
    });

    assert.deepEqual(ran, v5MigrationIds);
    assert.deepEqual(
      (await LastMigration.find({}, { sort: { _id: 1 } }).toArray()).map(({ _id }) => _id),
      [...v49MigrationIds, ...v5MigrationIds].toSorted((a, b) => a - b),
    );
  });
});
