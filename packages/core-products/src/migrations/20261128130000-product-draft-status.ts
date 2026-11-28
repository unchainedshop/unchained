import type { MigrationRepository } from '@unchainedshop/mongodb';
import { ProductsCollection, ProductStatus } from '../db/ProductsCollection.ts';

export default function migrateProductDraftStatus(repository: MigrationRepository) {
  repository?.register({
    id: 20261128130000,
    name: 'Store product DRAFT statuses as null',
    up: async () => {
      const { Products } = await ProductsCollection(repository.db);
      await Products.updateMany({ status: ProductStatus.DRAFT }, { $set: { status: null } });
    },
  });
}
