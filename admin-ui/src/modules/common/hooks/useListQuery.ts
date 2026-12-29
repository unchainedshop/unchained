import { useCallback } from 'react';
import { useRouter, type NextRouter } from 'next/router';
import type { ISortOptionInput } from '../../../gql/types';
import { DefaultLimit } from '../data/miscellaneous';
import { convertSortFieldsToQueryFormat, normalizeQuery } from '../utils/utils';

interface ListQuery extends Pick<NextRouter, 'query' | 'push' | 'isReady'> {
  queryString?: string;
  setQueryString: (searchString: string) => void;
  limit: number;
  offset: number;
  sortKeys: ISortOptionInput[];
  tags?: string[];
  /** Inactive entities are listed unless they are switched off explicitly. */
  includeInactive: boolean;
}

/**
 * The state of a list view (search, paging, sorting, filters) lives in the URL.
 * Reads the parameters that all lists share and updates the search text.
 */
const useListQuery = (): ListQuery => {
  const { query, push, isReady } = useRouter();

  const setQueryString = useCallback(
    (searchString: string) => {
      const { queryString, ...rest } = query;
      if (!searchString) {
        push({ query: normalizeQuery(rest) });
        return;
      }
      // a new search starts on the first page
      const { skip, ...withoutSkip } = rest;
      push({ query: normalizeQuery(withoutSkip, searchString, 'queryString') });
    },
    [query, push],
  );

  return {
    query,
    push,
    isReady,
    queryString: query.queryString as string,
    setQueryString,
    limit: parseInt(query.limit as string, 10) || DefaultLimit,
    offset: parseInt(query.skip as string, 10) || 0,
    sortKeys: convertSortFieldsToQueryFormat(query.sort || ''),
    tags: (query.tags as string)?.split(',') || undefined,
    includeInactive: query.includeInactive === 'true' || !query.includeInactive,
  };
};

export default useListQuery;
