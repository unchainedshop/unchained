import type { MigrationRepository } from '@unchainedshop/mongodb';

export default function migrateUnlimitedTokenSupply(repository: MigrationRepository) {
  repository?.register({
    id: 20261201120000,
    name: 'Store the unlimited supply of tokenized products as -1, 0 is sold out',
    up: async () => {
      await repository.db
        .collection('products')
        .updateMany(
          { type: 'TOKENIZED_PRODUCT', 'tokenization.supply': 0 },
          { $set: { 'tokenization.supply': -1 } },
        );
    },
  });
}
