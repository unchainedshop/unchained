import assert from 'node:assert';
import test from 'node:test';
import { setupDatabase, createLoggedInGraphqlFetch, waitForWork } from './helpers.js';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const download = async ({ url }) => (await fetch(url)).text();

const rowsOf = (csv) => {
  const [headerLine] = csv.split('\n', 1);
  const headers = headerLine.split(',');
  const values = [...csv.slice(headerLine.length + 1).matchAll(/"((?:[^"]|"")*)"/g)].map(([, value]) =>
    value.replaceAll('""', '"'),
  );
  return Array.from({ length: values.length / headers.length }, (_, row) =>
    Object.fromEntries(headers.map((header, column) => [header, values[row * headers.length + column]])),
  );
};

test.describe('Bulk Exporter', () => {
  let db;
  let graphqlFetch;

  const exportFiles = async (input) => {
    const {
      data: { addWork },
    } = await graphqlFetch({
      query: /* GraphQL */ `
        mutation addWork($input: JSON) {
          addWork(type: BULK_EXPORT, input: $input) {
            _id
          }
        }
      `,
      variables: { input },
    });
    await waitForWork(graphqlFetch, addWork._id);
    const {
      data: { work },
    } = await graphqlFetch({
      query: /* GraphQL */ `
        query work($workId: ID!) {
          work(workId: $workId) {
            result
          }
        }
      `,
      variables: { workId: addWork._id },
    });
    return work.result.files;
  };

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch();
  });

  test('exports filters and their options, each with its own texts', async () => {
    await db.collection('filter_texts').insertOne({
      _id: 'german-highlight',
      filterId: 'multichoice-filter',
      filterOptionValue: 'highlight',
      locale: 'de',
      title: 'Hervorgehoben',
    });
    const files = await exportFiles({
      type: 'FILTERS',
      exportFilters: true,
      exportFilterOptions: true,
      includeInactive: true,
    });

    const filters = await download(files.filters);
    assert.match(filters, /^"multichoice-filter",.*"Special"/m);
    assert.doesNotMatch(filters, /Hervorgehoben/);
    const options = await download(files.filterOptions);
    assert.match(options, /^"multichoice-filter:highlight",.*"Hervorgehoben"/m);
  }, 30000);

  test('exports products with the columns the import reads', async () => {
    await db
      .collection('products')
      .updateOne({ _id: 'simpleproduct' }, { $set: { meta: { seo: { title: 'Kaffee' } } } });
    const files = await exportFiles({ type: 'PRODUCTS', exportProducts: true, exportPrices: true });

    const product = rowsOf(await download(files.products)).find(({ _id }) => _id === 'simpleproduct');
    assert.partialDeepStrictEqual(product, {
      sku: 'SKU',
      baseUnit: 'ST',
      tags: 'tag-1;tag-2;highlight;test-tag',
      updated: '2019-09-10T14:29:37.015Z',
      published: '2019-07-30T09:23:57.329Z',
      'supply.weightInGram': '1570',
      'supply.heightInMillimeters': '250',
      'supply.lengthInMillimeters': '300',
      'supply.widthInMillimeters': '400',
      meta: '{"seo":{"title":"Kaffee"}}',
    });
    const prices = rowsOf(await download(files.prices));
    assert.deepStrictEqual(
      prices.find(({ productId }) => productId === 'simpleproduct'),
      {
        productId: 'simpleproduct',
        amount: '10000',
        currencyCode: 'CHF',
        countryCode: 'CH',
        isTaxable: 'true',
        isNetPrice: 'false',
        minQuantity: '0',
      },
    );
  }, 30000);

  test('exports users with ISO 8601 dates and reviews without votes', async () => {
    const files = await exportFiles({ type: 'USER', userId: 'admin', exportReviews: true });

    const [user] = rowsOf(await download(files.user));
    assert.match(user.created, ISO_DATE);
    const [review] = rowsOf(await download(files.reviews));
    assert.partialDeepStrictEqual(review, { productId: 'simpleproduct', 'vote.timestamp': '' });
  }, 30000);

  test('exports assortment tags the way the import splits them', async () => {
    const files = await exportFiles({
      type: 'ASSORTMENTS',
      exportAssortments: true,
      includeInactive: true,
    });

    const assortment = rowsOf(await download(files.assortments)).find(
      ({ _id }) => _id === 'simple-assortment',
    );
    assert.strictEqual(assortment.tags, 'tag-1;tag-2;highlight');
  }, 30000);
});
