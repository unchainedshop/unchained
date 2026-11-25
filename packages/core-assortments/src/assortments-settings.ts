import { slugify as defaultSlugify, type Tree } from '@unchainedshop/utils';
import { stored } from '@unchainedshop/cache';
import zipTreeByDeepness from './utils/tree-zipper/zipTreeByDeepness.ts';

export type AssortmentsSettingsOptions = Partial<{
  zipTree: (data: Tree<string>) => string[];
  slugify: (title: string) => string;
}>;

export const assortmentsSettings = {
  productIds: stored<string[]>('assortment-product-ids'),
  zipTree: zipTreeByDeepness,
  slugify: defaultSlugify,
  configureSettings: ({ zipTree, slugify }: AssortmentsSettingsOptions) => {
    Object.assign(assortmentsSettings, {
      productIds: stored<string[]>('assortment-product-ids'),
      zipTree: zipTree || zipTreeByDeepness,
      slugify: slugify || defaultSlugify,
    });
  },
};

export type AssortmentsSettings = typeof assortmentsSettings;
