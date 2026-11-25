import { filterOptionValues, type Filter, type SearchQuery } from '@unchainedshop/core-filters';
import type { Modules } from '../modules.ts';
import { FilterDirector, parseQueryArray } from '../directors/FilterDirector.ts';

export async function loadFilterOptionsService(
  this: Modules,
  filter: Filter,
  params: {
    searchQuery: SearchQuery;
    productIdSets: ReadonlySet<string>[];
  },
) {
  const { productIdSets, searchQuery } = params;
  const filterActions = await FilterDirector.actions({ searchQuery }, { modules: this });

  const filterQueryParsed = parseQueryArray(searchQuery?.filterQuery);
  const values = filterQueryParsed[filter.key];

  const allOptions = filterOptionValues(filter);
  const mappedOptions = await Promise.all(
    allOptions.map(async (value) => {
      const filterOptionProductIds = await FilterDirector.filterProductIds(
        filter,
        { values: [value] },
        { modules: this },
      );
      const filteredProductsCount = filterActions.countCommonProductIds([
        filterOptionProductIds,
        ...productIdSets,
      ]);

      const normalizedValues = values && this.filters.parse(filter, values, [value]);
      const isSelected = Boolean(normalizedValues && normalizedValues.indexOf(value) !== -1);

      if (!filteredProductsCount && !isSelected) {
        return null;
      }

      return {
        definition: { filterOption: value, ...filter },
        isSelected,
        filteredProductsCount,
      };
    }),
  );
  return mappedOptions.filter(Boolean);
}
