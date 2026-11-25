import { stored } from '@unchainedshop/cache';

export type FilterProductIds = [string[], Record<string, string[]>];

const createProductIdStore = () => {
  const memberships = stored<FilterProductIds>('filter-product-ids');
  return {
    setCachedProductIds: async (
      filterId: string,
      productIds: string[],
      productIdsMap: Record<string, string[]>,
    ) => ((await memberships.set(filterId, [productIds, productIdsMap])) ? 1 : 0),
    getCachedProductIds: memberships.get,
    purgeCachedProductIds: memberships.delete,
  };
};

export type FiltersSettingsOptions = Record<string, never>;

export const filtersSettings = {
  ...createProductIdStore(),
  configureSettings: () => {
    Object.assign(filtersSettings, createProductIdStore());
  },
};

export type FiltersSettings = typeof filtersSettings;
