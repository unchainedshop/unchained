import { setupDatabase, createLoggedInGraphqlFetch, disconnect, getServerBaseUrl } from './helpers.js';
import { ADMIN_TOKEN } from './seeds/users.js';
import { intervalUntilTimeout } from './wait.js';
import assert from 'node:assert';
import test from 'node:test';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const SVG = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';

test.describe('Bulk Importer', () => {
  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test.after(async () => {
    await disconnect();
  });

  // Await the worker result before asserting database state.
  const waitForImport = async (workId) => {
    const work = await intervalUntilTimeout(
      async () => {
        const { data: { work } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            query Work($workId: ID!) {
              work(workId: $workId) {
                _id
                status
                error
              }
            }
          `,
          variables: { workId },
        });
        return ['SUCCESS', 'FAILED'].includes(work?.status) ? work : false;
      },
      30000,
      300,
    );
    assert.ok(work, 'bulk import did not finish in time');
    assert.strictEqual(work.status, 'SUCCESS', `bulk import failed: ${JSON.stringify(work.error)}`);
  };

  test.describe('Import Products', () => {
    test('streams an upload spanning GridFS chunks through validation and the worker', async () => {
      const _id = 'streamed-product';
      const specification = {
        type: 'SIMPLE_PRODUCT',
        content: { en: { title: 'Sample', description: 'x'.repeat(5 * 1024 * 1024) } },
      };
      const events = [
        { entity: 'PRODUCT', operation: 'CREATE', payload: { _id, specification } },
        { entity: 'PRODUCT', operation: 'UPDATE', payload: { _id, specification: { sequence: 42 } } },
      ];
      const response = await fetch(`${getServerBaseUrl()}/bulk-import`, {
        method: 'POST',
        headers: { authorization: ADMIN_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ events }),
      });
      assert.strictEqual(response.status, 200);
      const work = await response.json();
      await waitForImport(work._id);
      assert.strictEqual(await db.collection('products').countDocuments({ _id, sequence: 42 }), 1);
      const completeTexts = await db.collection('product_texts').countDocuments({
        productId: _id,
        $expr: { $eq: [{ $strLenBytes: '$description' }, specification.content.en.description.length] },
      });
      assert.strictEqual(completeTexts, 1);
    });

    test('adds 1 Product CREATE event and 1 UPDATE event, followed by DELETE & CREATE again', async () => {
      const { data: { addWork } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addWork($input: JSON) {
            addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
              _id
            }
          }
        `,
        variables: {
          input: {
            events: [
              {
                entity: 'PRODUCT',
                operation: 'CREATE',
                payload: {
                  _id: 'A',
                  specification: {
                    sequence: 1,
                    tags: ['nice'],
                    type: 'SIMPLE_PRODUCT',
                    published: '2020-01-01T00:00:00Z',
                    commerce: {
                      salesUnit: 'ST',
                      salesQuantityPerUnit: '1',
                      defaultOrderQuantity: '6',
                      pricing: [
                        {
                          isTaxable: true,
                          isNetPrice: true,
                          countryCode: 'CH',
                          currencyCode: 'CHF',
                          amount: 10000,
                        },
                      ],
                    },
                    warehousing: {
                      baseUnit: 'ST',
                      dimensions: {
                        weightInGram: 0,
                        heightInMillimeters: 0,
                        lengthInMillimeters: 0,
                        widthInMillimeters: 0,
                      },
                    },
                    variationResolvers: [
                      {
                        vector: {
                          color: 'red',
                        },
                        productId: 'B',
                      },
                    ],
                    plan: {
                      billingInterval: 'DAYS',
                      billingIntervalCount: 1,
                      usageCalculationType: 'METERED',
                      trialInterval: 'DAYS',
                      trialIntervalCount: 1,
                    },
                    bundleItems: [
                      {
                        productId: 'c',
                        quantity: 1,
                        configuration: [
                          {
                            key: 'greeting',
                            value: 'For my Darling',
                          },
                        ],
                      },
                    ],
                    meta: {},
                    content: {
                      de: {
                        vendor: 'Herstellername',
                        brand: 'Marke',
                        title: 'Produktname',
                        slug: 'produktname',
                        subtitle: 'Short description',
                        description: 'Long description',
                        labels: ['Neu'],
                      },
                    },
                  },
                  media: [
                    {
                      _id: 'product-a-format',
                      asset: {
                        _id: 'format-v1',
                        fileName: 'test-image.png',
                        url: PNG,
                      },
                      tags: ['big'],
                      meta: {},
                      content: {
                        de: {
                          title: 'Produktname',
                          subtitle: 'Short description',
                        },
                      },
                    },
                  ],
                  variations: [
                    {
                      key: 'color',
                      type: 'COLOR',
                      options: [
                        {
                          value: 'ff0000',
                          content: {
                            de: {
                              title: 'Rot',
                              subtitle: '',
                            },
                          },
                        },
                      ],
                      content: {
                        de: {
                          title: 'Farbe',
                          subtitle: 'Farbvariante',
                        },
                      },
                    },
                  ],
                },
              },
              {
                entity: 'PRODUCT',
                operation: 'UPDATE',
                payload: {
                  _id: 'A',
                  specification: {
                    tags: ['awesome'],
                    meta: {
                      something: 1,
                    },
                  },
                  media: [
                    {
                      _id: 'product-a-format',
                      asset: {
                        _id: 'format-v1',
                        fileName: 'test-image-updated.png',
                        url: PNG,
                      },
                      tags: ['big'],
                      meta: {},
                      content: {
                        de: {
                          title: 'Produktname',
                          subtitle: 'Short description',
                        },
                      },
                    },
                    {
                      _id: 'product-a-meteor',
                      asset: {
                        _id: 'meteor',
                        fileName: 'meteor-blue.png',
                        url: PNG,
                      },
                      tags: ['small'],
                      meta: {},
                      content: {
                        de: {
                          title: 'Will Meteor die?',
                        },
                      },
                    },
                  ],
                },
              },
              {
                entity: 'PRODUCT',
                operation: 'REMOVE',
                payload: {
                  _id: 'A',
                },
              },
              {
                entity: 'PRODUCT',
                operation: 'CREATE',
                payload: {
                  _id: 'A',
                  specification: {
                    sequence: 2,
                    tags: ['awesome2'],
                    type: 'SIMPLE_PRODUCT',
                    published: '2020-01-01T00:00:00Z',
                    commerce: {
                      salesUnit: 'ST',
                      salesQuantityPerUnit: '1',
                      defaultOrderQuantity: '6',
                      pricing: [
                        {
                          isTaxable: true,
                          isNetPrice: true,
                          countryCode: 'CH',
                          currencyCode: 'CHF',
                          amount: 10000,
                        },
                      ],
                    },
                    meta: {},
                    content: {
                      de: {
                        vendor: 'Herstellername',
                        brand: 'Marke',
                        title: 'Produktname',
                        slug: 'produktname',
                        subtitle: 'Short description',
                        description: 'Long description',
                        labels: ['Neu'],
                      },
                    },
                  },
                },
              },
            ],
          },
        },
      });
      assert.ok(addWork);
      await waitForImport(addWork._id);

      const Products = db.collection('products');

      const result = await intervalUntilTimeout(async () => {
        const product = await Products.findOne({ tags: 'awesome2' });
        return !!product;
      }, 20000);

      assert.strictEqual(result, true);
    }, 45000);

    test('imports the tokenization of an off-chain ticket product', async () => {
      const { data: { addWork } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addWork($input: JSON) {
            addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
              _id
            }
          }
        `,
        variables: {
          input: {
            events: [
              {
                entity: 'PRODUCT',
                operation: 'CREATE',
                payload: {
                  _id: 'ticket-event',
                  specification: {
                    type: 'TOKENIZED_PRODUCT',
                    published: '2020-01-01T00:00Z',
                    tokenization: {
                      contractStandard: 'ERC721',
                      supply: 100,
                      ercMetadataProperties: { slot: '2030-01-01T19:30:00.000Z', category: 'jazz' },
                    },
                    content: { de: { title: 'Konzert' } },
                  },
                },
              },
              {
                entity: 'PRODUCT',
                operation: 'UPDATE',
                payload: {
                  _id: 'ticket-event',
                  specification: {
                    published: '2020-01-02T00:00:00.000Z',
                    tokenization: {
                      contractStandard: 'ERC721',
                      supply: 80,
                      ercMetadataProperties: { slot: '2030-01-02T19:30:00.000Z', category: 'jazz' },
                    },
                  },
                },
              },
            ],
          },
        },
      });
      assert.ok(addWork);
      await waitForImport(addWork._id);

      const {
        data: { product },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query TicketEvent($productId: ID!) {
            product(productId: $productId) {
              published
              ... on TokenizedProduct {
                contractAddress
                contractConfiguration {
                  tokenId
                  supply
                  ercMetadataProperties
                }
              }
            }
          }
        `,
        variables: { productId: 'ticket-event' },
      });
      assert.strictEqual(new Date(product.published).toISOString(), '2020-01-02T00:00:00.000Z');
      assert.strictEqual(product.contractAddress, null);
      assert.deepStrictEqual(product.contractConfiguration, {
        tokenId: null,
        supply: 80,
        ercMetadataProperties: { slot: '2030-01-02T19:30:00.000Z', category: 'jazz' },
      });
    }, 45000);
  });

  test.describe('Import Product Variations', () => {
    const variation = (key) => ({
      _id: `ordered-${key}`,
      key,
      type: 'TEXT',
      options: [{ value: `${key}-1`, content: { de: { title: `${key} 1` } } }],
      content: { de: { title: key } },
    });

    const importVariations = async (operation, keys) => {
      const { data: { addWork } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addWork($input: JSON) {
            addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
              _id
            }
          }
        `,
        variables: {
          input: {
            events: [
              {
                entity: 'PRODUCT',
                operation,
                payload: {
                  _id: 'ORDERED',
                  specification: {
                    type: 'CONFIGURABLE_PRODUCT',
                    content: { de: { title: 'Ordered variations' } },
                  },
                  variations: keys.map(variation),
                },
              },
            ],
          },
        },
      });
      assert.ok(addWork);
      await waitForImport(addWork._id);
    };

    const variationKeys = async () => {
      const { data: { product } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query OrderedVariations {
            product(productId: "ORDERED") {
              ... on ConfigurableProduct {
                variations {
                  key
                }
              }
            }
          }
        `,
      });
      return product.variations.map(({ key }) => key);
    };

    test('keeps the variations in the order of the payload, also after a reorder', async () => {
      await importVariations('CREATE', ['size', 'color', 'length', 'width']);
      assert.deepStrictEqual(await variationKeys(), ['size', 'color', 'length', 'width']);

      await importVariations('UPDATE', ['width', 'length', 'color', 'size']);
      assert.deepStrictEqual(await variationKeys(), ['width', 'length', 'color', 'size']);
    }, 30000);
  });

  test.describe('Import Filters', () => {
    test('adds 1 CREATE and 1 UPDATE event', async () => {
      const { data: { addWork } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addWork($input: JSON) {
            addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
              _id
            }
          }
        `,
        variables: {
          input: {
            events: [
              {
                entity: 'FILTER',
                operation: 'CREATE',
                payload: {
                  _id: 'Filter A',
                  specification: {
                    key: 'size_cm',
                    isActive: true,
                    type: 'SINGLE_CHOICE',
                    options: [
                      {
                        value: '10',
                        content: {
                          de: {
                            title: '10 cm',
                            subtitle: '',
                          },
                        },
                      },
                    ],
                    content: {
                      de: {
                        title: 'Size',
                        subtitle: 'Size of product in centimeters',
                      },
                    },
                    meta: {},
                  },
                },
              },
              {
                entity: 'FILTER',
                operation: 'UPDATE',
                payload: {
                  _id: 'Filter A',
                  specification: {
                    isActive: false,
                    options: [
                      {
                        value: '10',
                        content: {
                          de: {
                            title: '10 cm',
                            subtitle: '',
                          },
                        },
                      },
                      {
                        value: '20',
                        content: {
                          de: {
                            title: '20 cm',
                            subtitle: '',
                          },
                        },
                      },
                    ],
                    meta: {},
                  },
                },
              },
            ],
          },
        },
      });

      assert.ok(addWork);
      await waitForImport(addWork._id);

      const Filters = db.collection('filters');

      const result = await intervalUntilTimeout(async () => {
        const filter = await Filters.findOne({ _id: 'Filter A' });
        return filter.isActive === false;
      }, 15000);

      assert.strictEqual(result, true);
    }, 30000);

    test('keeps omitted options and inserts new filters without options', async () => {
      const importFilter = async (_id, operation, specification, options = {}) => {
        const { data: { addWork } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            mutation addWork($input: JSON) {
              addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
                _id
              }
            }
          `,
          variables: {
            input: {
              events: [{ entity: 'FILTER', operation, payload: { _id, specification } }],
              ...options,
            },
          },
        });
        await waitForImport(addWork._id);
        return (await db.collection('filters').findOne({ _id }))?.options;
      };
      const specification = {
        key: 'width_cm',
        type: 'SINGLE_CHOICE',
        content: { de: { title: 'Width' } },
      };

      await importFilter('Filter B', 'CREATE', {
        ...specification,
        options: [{ value: '10' }, { value: '20' }],
      });
      assert.deepStrictEqual(await importFilter('Filter B', 'UPDATE', { isActive: true }), ['10', '20']);
      assert.deepStrictEqual(
        await importFilter('Filter B', 'CREATE', specification, { createShouldUpsertIfIDExists: true }),
        ['10', '20'],
      );
      assert.deepStrictEqual(await importFilter('Filter B', 'UPDATE', { options: [{ value: '30' }] }), [
        '30',
      ]);
      assert.deepStrictEqual(
        await importFilter(
          'Filter C',
          'CREATE',
          { ...specification, key: 'depth_cm' },
          { createShouldUpsertIfIDExists: true },
        ),
        [],
      );
      assert.deepStrictEqual(
        await importFilter(
          'Filter D',
          'UPDATE',
          { ...specification, key: 'height_cm' },
          { updateShouldUpsertIfIDNotExists: true },
        ),
        [],
      );
    }, 30000);
  });

  test.describe('Import Assortments', () => {
    test('adds 2 CREATE and 1 UPDATE event', async () => {
      const { data: { addWork } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addWork($input: JSON) {
            addWork(type: BULK_IMPORT, input: $input, retries: 0, priority: 10) {
              _id
            }
          }
        `,
        variables: {
          input: {
            events: [
              {
                entity: 'ASSORTMENT',
                operation: 'CREATE',
                payload: {
                  _id: 'Assortment B',
                  specification: {
                    sequence: 2,
                    isActive: true,
                    isRoot: false,
                    content: {
                      de: {
                        title: 'Groceries Child Category',
                        slug: 'groceries',
                        subtitle: 'Short description',
                        description: 'Long description',
                      },
                    },
                  },
                },
              },
              {
                entity: 'ASSORTMENT',
                operation: 'CREATE',
                payload: {
                  _id: 'Assortment A',
                  specification: {
                    sequence: 1,
                    isActive: true,
                    isRoot: true,
                    tags: ['food'],
                    meta: {},
                    content: {
                      de: {
                        title: 'Groceries',
                        slug: 'groceries',
                        subtitle: 'Short description',
                        description: 'Long description',
                      },
                    },
                  },
                  products: [
                    {
                      _id: 'assortment-product',
                      productId: 'A',
                      tags: ['big'],
                      meta: {},
                    },
                  ],
                  children: [
                    {
                      _id: 'assortment-link',
                      sortKey: 0,
                      assortmentId: 'Assortment B',
                      tags: [],
                      meta: {},
                    },
                  ],
                  filters: [
                    {
                      _id: 'assortment-filter',
                      filterId: 'Filter A',
                      tags: [],
                      meta: {},
                    },
                  ],
                  media: [
                    {
                      asset: {
                        fileName: 'logo-light.svg',
                        url: SVG,
                      },
                      tags: ['big'],
                      meta: {},
                      content: {
                        de: {
                          title: 'assormtneName',
                          subtitle: 'Short description',
                        },
                      },
                    },
                  ],
                },
              },
              {
                entity: 'ASSORTMENT',
                operation: 'UPDATE',
                payload: {
                  _id: 'Assortment A',
                  specification: {
                    tags: ['base'],
                  },
                  products: [
                    {
                      productId: 'A',
                      tags: ['small'],
                      meta: {},
                    },
                  ],
                  media: [
                    {
                      _id: 'assortment-a-meteor',
                      asset: {
                        _id: 'assortment-asset-update',
                        fileName: 'meteor-blue.png',
                        url: PNG,
                      },
                      tags: ['small'],
                      meta: {},
                      content: {
                        de: {
                          title: 'Will Meteor die?',
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      });

      assert.ok(addWork);
      await waitForImport(addWork._id);

      const Assortments = db.collection('assortments');
      const AssortmentMedia = db.collection('assortment_media');

      const assortmentHasBaseTag = await intervalUntilTimeout(async () => {
        const assortment = await Assortments.findOne({ _id: 'Assortment A' });

        return assortment?.tags.includes('base');
      }, 15000);

      const updatedAssortmentMediaHasSmallTag = await intervalUntilTimeout(async () => {
        const assortmentMedia = await AssortmentMedia.findOne({
          _id: 'assortment-a-meteor',
        });
        return assortmentMedia?.tags.includes('small');
      }, 15000);
      assert.strictEqual(updatedAssortmentMediaHasSmallTag, true);
      assert.strictEqual(assortmentHasBaseTag, true);

      const AssortmentProducts = db.collection('assortment_products');

      const productLinkHasBeenReplaced = await intervalUntilTimeout(async () => {
        const productLinksCount = await AssortmentProducts.countDocuments({
          assortmentId: 'Assortment A',
        });
        return productLinksCount === 1;
      }, 15000);

      assert.strictEqual(productLinkHasBeenReplaced, true);
    }, 60000);
  });
});
