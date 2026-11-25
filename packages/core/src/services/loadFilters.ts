import { type SearchQuery, defaultFilterSelector } from '@unchainedshop/core-filters';
import type { Modules } from '../modules.ts';
import { FilterDirector, parseQueryArray } from '../directors/FilterDirector.ts';
import { loadFilterOptionsService } from './loadFilterOptions.ts';

export async function loadFiltersService(
  this: Modules,
  searchQuery: SearchQuery,
  options: {
    productIds: string[];
    locale?: Intl.Locale;
    userId?: string;
  },
) {
  const filterActions = await FilterDirector.actions({ searchQuery }, { modules: this });
  const filterSelector = await filterActions.transformFilterSelector(
    defaultFilterSelector(searchQuery),
    options,
  );

  if (!filterSelector) return [];

  const otherFilters = await this.filters.findFilters({
    ...filterSelector,
    limit: 0,
    includeInactive: true,
  });

  const extractedFilterIds = (filterSelector?._id as any)?.$in || [];
  const sortedFilters = otherFilters.toSorted((left, right) => {
    const leftIndex = extractedFilterIds.indexOf(left._id);
    const rightIndex = extractedFilterIds.indexOf(right._id);
    return leftIndex - rightIndex;
  });

  const productIdSet = new Set(options.productIds || []);
  const filterQueryParsed = parseQueryArray(searchQuery.filterQuery);
  const selections = await Promise.all(
    sortedFilters
      .filter((filter) => filterQueryParsed[filter.key])
      .map(async (filter) => ({
        filter,
        productIdSet: await FilterDirector.filterProductIds(
          filter,
          { values: filterQueryParsed[filter.key] },
          { modules: this },
        ),
      })),
  );
  const selectedKeys = new Set(selections.map(({ filter }) => filter.key));
  const narrowedProductIdSets = new Map<string | undefined, ReadonlySet<string>>();
  const narrowedBySelectionsOtherThan = (key: string) =>
    narrowedProductIdSets.getOrInsertComputed(selectedKeys.has(key) ? key : undefined, (ignoredKey) =>
      selections
        .filter(({ filter }) => filter.key !== ignoredKey)
        .reduce<ReadonlySet<string>>(
          (narrowed, selection) => narrowed.intersection(selection.productIdSet),
          productIdSet,
        ),
    );

  return Promise.all(
    sortedFilters.map(async (filter) => {
      const filterProductIdSet = await FilterDirector.filterProductIds(
        filter,
        { values: [undefined] },
        { modules: this },
      );
      const selectedProductIdSet = selections.find(
        (selection) => selection.filter === filter,
      )?.productIdSet;
      const otherSelectionsProductIdSet = narrowedBySelectionsOtherThan(filter.key);

      let productsCount: number | undefined;
      const countProducts = () =>
        (productsCount ??= filterActions.countCommonProductIds([filterProductIdSet, productIdSet]));

      return {
        definition: filter,
        isSelected: selectedKeys.has(filter.key),
        productsCount: countProducts,
        filteredProductsCount: () => {
          if (selectedProductIdSet) {
            return filterActions.countCommonProductIds([
              selectedProductIdSet,
              filterProductIdSet,
              otherSelectionsProductIdSet,
            ]);
          }
          if (otherSelectionsProductIdSet === productIdSet) return countProducts();
          return filterActions.countCommonProductIds([filterProductIdSet, otherSelectionsProductIdSet]);
        },
        options: () =>
          loadFilterOptionsService.call(this, filter, {
            searchQuery,
            productIdSets: [filterProductIdSet, otherSelectionsProductIdSet],
          }),
      };
    }),
  );
}
