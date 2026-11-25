import { stored } from '@unchainedshop/cache';

export type FilterProductIds = [string[], Record<string, string[]>];

export type FiltersSettingsOptions = Record<string, never>;

export const filtersSettings = {
  productIds: stored<FilterProductIds>('filter-product-ids'),
  configureSettings: () => {
    filtersSettings.productIds = stored<FilterProductIds>('filter-product-ids');
  },
};

export type FiltersSettings = typeof filtersSettings;
