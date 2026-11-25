import type { MigrationRepository } from '@unchainedshop/mongodb';

export default function dropFilterProductIdCache(repository: MigrationRepository) {
  repository?.register({
    id: 20261125120000,
    name: 'Drop the filter product id cache collection, the cache adapter keeps the memberships now',
    up: async () => {
      const collections = await repository.db
        .listCollections({ name: 'filter_productId_cache' })
        .toArray();
      if (collections.length) await repository.db.dropCollection('filter_productId_cache');
    },
  });
}
