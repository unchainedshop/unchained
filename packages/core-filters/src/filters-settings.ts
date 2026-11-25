import { stored } from '@unchainedshop/cache';

export type FilterProductIds = [string[], Record<string, string[]>];

const CACHE_TTL_MS = parseInt(process.env.UNCHAINED_FILTER_CACHE_TTL_MS || '60000', 10);

const createProductIdStore = () => {
  const memberships = stored<FilterProductIds>('filter-product-ids', {
    ttl: process.env.NODE_ENV === 'production' ? CACHE_TTL_MS : 0,
  });
  return {
    setCachedProductIds: async (
      filterId: string,
      productIds: string[],
      productIdsMap: Record<string, string[]>,
      computedAt = 0,
    ) => ((await memberships.set(filterId, [productIds, productIdsMap], computedAt)) ? 1 : 0),
    getCachedProductIds: async (
      filterId: string,
      build?: () => Promise<{ value: FilterProductIds; generation: number }>,
    ) => (await memberships.get(filterId, build)) ?? null,
    purgeCachedProductIds: (filterId: string) => memberships.delete(filterId),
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
