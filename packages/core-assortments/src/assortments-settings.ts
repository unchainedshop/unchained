import { slugify as defaultSlugify, type Tree } from '@unchainedshop/utils';
import { stored } from '@unchainedshop/cache';
import zipTreeByDeepness from './utils/tree-zipper/zipTreeByDeepness.ts';

const createProductIdStore = () => {
  const productIds = stored<string[]>('assortment-product-ids');
  return {
    setCachedProductIds: async (assortmentId: string, assortmentProductIds: string[]) =>
      (await productIds.set(assortmentId, assortmentProductIds)) ? 1 : 0,
    getCachedProductIds: (assortmentId: string, build?: () => Promise<{ value: string[] }>) =>
      productIds.get(assortmentId, build),
    purgeCachedProductIds: (assortmentId: string) => productIds.delete(assortmentId),
  };
};

export type AssortmentsSettingsOptions = Partial<{
  zipTree: (data: Tree<string>) => string[];
  slugify: (title: string) => string;
}>;

export const assortmentsSettings = {
  ...createProductIdStore(),
  zipTree: zipTreeByDeepness,
  slugify: defaultSlugify,
  configureSettings: ({ zipTree, slugify }: AssortmentsSettingsOptions) => {
    Object.assign(assortmentsSettings, createProductIdStore(), {
      zipTree: zipTree || zipTreeByDeepness,
      slugify: slugify || defaultSlugify,
    });
  },
};

export type AssortmentsSettings = typeof assortmentsSettings;
