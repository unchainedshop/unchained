import { describe, it } from 'node:test';
import assert from 'node:assert';
import { filtersSettings } from '@unchainedshop/core-filters';
import { FilterDirector, parseQueryArray } from './FilterDirector.ts';
import { FilterAdapter } from './FilterAdapter.ts';

describe('FilterDirector', () => {
  describe('parseQueryArray', () => {
    it('should return empty object for undefined', () => {
      assert.deepEqual(parseQueryArray(undefined), {});
    });

    it('should return empty object for empty array', () => {
      assert.deepEqual(parseQueryArray([]), {});
    });

    it('should parse single key-value pair', () => {
      const result = parseQueryArray([{ key: 'color', value: 'red' }]);
      assert.deepEqual(result, { color: ['red'] });
    });

    it('should concatenate values for same key', () => {
      const result = parseQueryArray([
        { key: 'color', value: 'red' },
        { key: 'color', value: 'blue' },
      ]);
      assert.deepEqual(result, { color: ['red', 'blue'] });
    });

    it('should handle multiple different keys', () => {
      const result = parseQueryArray([
        { key: 'color', value: 'red' },
        { key: 'size', value: 'large' },
      ]);
      assert.deepEqual(result, { color: ['red'], size: ['large'] });
    });

    it('should parse keys named like object properties', () => {
      const result = parseQueryArray([
        { key: 'constructor', value: 'a' },
        { key: 'constructor', value: 'b' },
      ]);
      assert.deepEqual(result, { constructor: ['a', 'b'] });
    });

    it('should not select keys named like object properties that were not queried', () => {
      assert.strictEqual(parseQueryArray([{ key: 'color', value: 'red' }]).constructor, undefined);
    });
  });

  describe('productFacetedSearch', () => {
    const hitsByRelevance = ['p5', 'p3', 'p9', 'p1', 'p7'];

    const facetedSearch = (
      productIdMaps: Record<string, Record<string, string[]>>,
      filterQuery: { key: string; value: string }[],
    ) => {
      const director = {
        ...FilterDirector,
        cachedProductIdMap: async (filter) => {
          const productIdMap = productIdMaps[filter.key];
          return [Object.values(productIdMap).flat(), productIdMap];
        },
      };
      const modules = {
        filters: {
          findFilters: async () => Object.keys(productIdMaps).map((key) => ({ _id: key, key })),
          parse: (filter, values) => values,
        },
      };
      return director.productFacetedSearch(
        hitsByRelevance,
        { searchQuery: { filterQuery }, filterSelector: {} } as any,
        { modules } as any,
      );
    };

    it('should keep the input order when a filter matches fewer products than the input', async () => {
      const result = await facetedSearch({ brand: { nike: ['p1', 'p3', 'p5'] } }, [
        { key: 'brand', value: 'nike' },
      ]);
      assert.deepStrictEqual(result, ['p5', 'p3', 'p1']);
    });

    it('should keep the input order across several filters and values', async () => {
      const result = await facetedSearch(
        {
          brand: { nike: ['p1', 'p5'], adidas: ['p3', 'p8'] },
          color: { red: ['p1', 'p3', 'p5', 'p7'] },
        },
        [
          { key: 'brand', value: 'nike' },
          { key: 'brand', value: 'adidas' },
          { key: 'color', value: 'red' },
        ],
      );
      assert.deepStrictEqual(result, ['p5', 'p3', 'p1']);
    });
  });

  describe('productFacetedSearch from cached memberships', () => {
    const hitsByRelevance = ['p5', 'p3', 'p9', 'p1', 'p7'];
    const memberships: Record<string, [string[], Record<string, string[]>]> = {
      brand: [['p1', 'p3', 'p5', 'p8'], { nike: ['p1', 'p5'], adidas: ['p3', 'p8'], puma: [] }],
      color: [['p1', 'p3', 'p5', 'p7'], { red: ['p1', 'p3', 'p5', 'p7'] }],
      size: [['p9'], { xl: ['p9'] }],
    };
    const modules = {
      filters: {
        findFilters: async () => Object.keys(memberships).map((key) => ({ _id: key, key })),
        parse: (filter, values) => values,
      },
    };
    const facetedSearch = (filterQuery: { key: string; value: string }[]) =>
      FilterDirector.productFacetedSearch(
        hitsByRelevance,
        { searchQuery: { filterQuery }, filterSelector: {} } as any,
        { modules } as any,
      );

    it('requests every selected filter before the first answers, so a cache can batch them', async (t) => {
      const requested: string[] = [];
      const answers: (() => void)[] = [];
      t.mock.method(
        filtersSettings.productIds,
        'get',
        (filterId: string) =>
          new Promise((resolve) => {
            requested.push(filterId);
            answers.push(() => resolve(memberships[filterId]));
          }),
      );
      const result = facetedSearch([
        { key: 'brand', value: 'nike' },
        { key: 'brand', value: 'adidas' },
        { key: 'color', value: 'red' },
      ]);

      await new Promise((resolve) => setImmediate(resolve));
      assert.deepStrictEqual(requested, ['brand', 'color']);
      for (const answer of answers) answer();
      assert.deepStrictEqual(await result, ['p5', 'p3', 'p1']);
    });

    it('matches nothing for a value without products and ignores selections without a filter', async (t) => {
      t.mock.method(
        filtersSettings.productIds,
        'get',
        async (filterId: string) => memberships[filterId],
      );
      assert.deepStrictEqual(await facetedSearch([{ key: 'brand', value: 'puma' }]), []);
      assert.deepStrictEqual(await facetedSearch([{ key: 'material', value: 'wool' }]), hitsByRelevance);
    });
  });

  describe('filterProductIds from cached memberships', () => {
    it('builds the Set of a cached product id list once', async (t) => {
      let cached: [string[], Record<string, string[]>] = [
        ['p1', 'p2', 'p3'],
        { nike: ['p1', 'p3'], adidas: ['p2'] },
      ];
      t.mock.method(filtersSettings.productIds, 'get', async () => cached);
      const modules = { filters: { parse: (filter, values) => values } };
      const read = (values: (string | undefined)[]) =>
        FilterDirector.filterProductIds(
          { _id: 'brand', key: 'brand' } as any,
          { values } as any,
          {
            modules,
          } as any,
        );

      const all = await read([undefined]);
      assert.strictEqual(await read([undefined]), all);
      assert.deepStrictEqual([...all], ['p1', 'p2', 'p3']);
      const nike = await read(['nike']);
      assert.strictEqual(await read(['nike']), nike);
      assert.deepStrictEqual([...nike], ['p1', 'p3']);
      assert.deepStrictEqual([...(await read(['nike', 'adidas']))].sort(), ['p1', 'p2', 'p3']);

      // A reload brings new arrays, and with them new Sets.
      cached = [['p1'], { nike: ['p1'] }];
      const reloaded = await read(['nike']);
      assert.notStrictEqual(reloaded, nike);
      assert.deepStrictEqual([...reloaded], ['p1']);
    });
  });

  describe('countCommonProductIds', () => {
    const productIdSets = [
      new Set(['shirt-s', 'shirt-m', 'dress-s', 'coat-m', 'coat-l']),
      new Set(['shirt-s', 'shirt-m', 'dress-s', 'coat-m']),
      new Set(['shirt-s', 'shirt-m', 'coat-m', 'hat']),
    ];
    const countWith = async (t, adapter) => {
      t.mock.method(FilterDirector, 'getAdapters', () => [adapter]);
      const filterActions = await FilterDirector.actions({ searchQuery: {} }, { modules: {} } as any);
      return filterActions.countCommonProductIds(productIdSets);
    };

    it('counts the products in all of the Sets', async (t) => {
      assert.strictEqual(await countWith(t, FilterAdapter), 3);
    });

    it('counts what aggregateProductIds returns for them', async (t) => {
      const aggregated: string[][] = [];
      const count = await countWith(t, {
        ...FilterAdapter,
        actions: (params) => ({
          ...FilterAdapter.actions(params),
          aggregateProductIds: ({ productIds }) => {
            aggregated.push(productIds);
            return [...new Set(productIds.map((productId) => productId.split('-')[0]))];
          },
        }),
      });
      assert.strictEqual(count, 2);
      assert.deepStrictEqual(
        aggregated.map((productIds) => productIds.toSorted()),
        [['coat-m', 'shirt-m', 'shirt-s']],
      );
    });
  });
});
