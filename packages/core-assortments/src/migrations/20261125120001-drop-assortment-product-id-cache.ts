import type { MigrationRepository } from '@unchainedshop/mongodb';

export default function dropAssortmentProductIdCache(repository: MigrationRepository) {
  repository?.register({
    id: 20261125120001,
    name: 'Drop the assortment product id cache collection, the cache adapter keeps the product ids now',
    up: async () => {
      const collections = await repository.db
        .listCollections({ name: 'assortment_productId_cache' })
        .toArray();
      if (collections.length) await repository.db.dropCollection('assortment_productId_cache');
    },
  });
}
