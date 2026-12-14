import { createLogger } from '@unchainedshop/logger';
import type { MigrationRepository } from '@unchainedshop/mongodb';
import { ProductsCollection } from '../db/ProductsCollection.ts';

const logger = createLogger('unchained:core-products:migrations');

export default function migratePriceFlags(repository: MigrationRepository) {
  repository?.register({
    id: 20261211120000,
    name: 'Store false for the missing isTaxable and isNetPrice of product prices',
    up: async () => {
      const { Products } = await ProductsCollection(repository.db);
      const notBoolean = { $not: { $type: 'bool' } };
      for (const flag of ['isTaxable', 'isNetPrice']) {
        const { modifiedCount } = await Products.updateMany(
          { 'commerce.pricing': { $elemMatch: { [flag]: notBoolean } } },
          { $set: { [`commerce.pricing.$[price].${flag}`]: false } },
          { arrayFilters: [{ [`price.${flag}`]: notBoolean }] },
        );
        if (modifiedCount)
          logger.info(`Stored ${flag}: false in the prices of ${modifiedCount} product(s)`);
      }
    },
  });
}
