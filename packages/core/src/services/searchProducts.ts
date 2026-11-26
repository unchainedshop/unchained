import {
  defaultFilterSelector,
  defaultProductSelector,
  defaultSortStage,
  type SearchQuery,
} from '@unchainedshop/core-filters';
import type { Assortment } from '@unchainedshop/core-assortments';
import type { Modules } from '../modules.ts';
import { FilterDirector, type SearchProductsOptions } from '../directors/index.ts';

const assortmentScope = async (
  modules: Modules,
  assortment: Assortment | null,
  ignoreChildAssortments?: boolean,
) => ({
  productIds: await modules.assortments.findProductIds({ assortment, ignoreChildAssortments }),
  filterIds: assortment
    ? await modules.assortments.filters.findFilterIds({ assortmentId: assortment._id })
    : [],
});

export async function searchProductsService(
  this: Modules,
  {
    assortmentId,
    assortment,
    ignoreChildAssortments,
    ...query
  }: SearchQuery & { assortmentId?: string; assortment?: Assortment; ignoreChildAssortments?: boolean },
  options: { locale: Intl.Locale; userId?: string },
) {
  const scope =
    assortment ?? (assortmentId ? await this.assortments.findAssortment({ assortmentId }) : undefined);
  const searchQuery: SearchQuery =
    scope !== undefined
      ? { ...query, ...(await assortmentScope(this, scope, ignoreChildAssortments)) }
      : query;
  const filterActions = await FilterDirector.actions({ searchQuery }, { modules: this });

  const filterSelector = await filterActions.transformFilterSelector(
    defaultFilterSelector(searchQuery),
    options,
  );
  const productSelector = await filterActions.transformProductSelector(
    defaultProductSelector(searchQuery, { modules: this }),
    options,
  );
  const sortStage = await filterActions.transformSortStage(defaultSortStage(searchQuery), options);

  const searchConfiguration: SearchProductsOptions = {
    searchQuery,
    filterSelector,
    productSelector,
    sortStage,
    ...options,
  };

  if (searchQuery.productIds?.length === 0) {
    // Restricted to an empty array of products
    // will always lead to an empty result
    return {
      searchConfiguration,
      aggregatedTotalProductIds: [],
      aggregatedFilteredProductIds: [],
      totalProductIds: [],
    };
  }

  const totalProductIds =
    (await filterActions.searchProducts(searchQuery, searchConfiguration)) ||
    (await this.products.findProductIds({ includeDrafts: searchQuery.includeInactive }));

  const filteredProductIds = await FilterDirector.productFacetedSearch(
    totalProductIds,
    searchConfiguration,
    { modules: this },
  );

  const aggregatedTotalProductIds = filterActions.aggregateProductIds({
    productIds: totalProductIds,
  });

  const aggregatedFilteredProductIds = filterActions.aggregateProductIds({
    productIds: filteredProductIds,
  });

  return {
    searchConfiguration,
    totalProductIds,
    aggregatedTotalProductIds,
    aggregatedFilteredProductIds,
  };
}
