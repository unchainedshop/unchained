import test from 'node:test';
import assert from 'node:assert';
import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  createAnonymousGraphqlFetch,
  disconnect,
} from './helpers.js';
import { ADMIN_TOKEN } from './seeds/users.js';
import { SimpleProduct } from './seeds/products.js';

test.describe('Product: Commerce', async () => {
  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test.after(async () => {
    await disconnect();
  });

  test.describe('mutation.updateProductCommerce for admin user should', async () => {
    test('Update product pricing successfuly', async () => {
      const { data: { updateProductCommerce } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
            updateProductCommerce(productId: $productId, commerce: $commerce) {
              _id
              sequence
              status
              tags
              updated
              created
              published
              texts {
                _id
              }
              media {
                _id
              }
              reviews {
                _id
              }
              assortmentPaths {
                links {
                  link {
                    _id
                  }
                  assortmentId
                }
              }
              siblings {
                _id
              }
              ... on SimpleProduct {
                catalogPrice {
                  amount
                  isTaxable
                  isNetPrice
                  currencyCode
                }
              }
            }
          }
        `,
        variables: {
          productId: SimpleProduct._id,
          commerce: {
            pricing: [
              {
                amount: 100,
                minQuantity: 0,
                isTaxable: true,
                isNetPrice: false,
                currencyCode: 'CHF',
                countryCode: 'CH',
              },
            ],
          },
        },
      });

      assert.partialDeepStrictEqual(updateProductCommerce, {
        _id: SimpleProduct._id,
        catalogPrice: {
          amount: 100,
          isTaxable: true,
          isNetPrice: false,
          currencyCode: 'CHF',
        },
      });
    });

    test('reject a price without isTaxable and store one without isNetPrice as gross', async () => {
      const query = /* GraphQL */ `
        mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
          updateProductCommerce(productId: $productId, commerce: $commerce) {
            _id
          }
        }
      `;
      const price = { amount: 200, currencyCode: 'CHF', countryCode: 'CH' };
      const { errors } = await graphqlFetch({
        query,
        variables: { productId: SimpleProduct._id, commerce: { pricing: [price] } },
      });
      const messages = errors.map(({ message }) => message).join('\n');
      assert.match(messages, /required field "isTaxable"/);
      assert.doesNotMatch(messages, /isNetPrice/);

      await graphqlFetch({
        query,
        variables: {
          productId: SimpleProduct._id,
          commerce: { pricing: [{ ...price, isTaxable: true }] },
        },
      });
      const { commerce } = await db.collection('products').findOne({ _id: SimpleProduct._id });
      assert.deepStrictEqual(commerce.pricing, [
        { ...price, minQuantity: 0, isTaxable: true, isNetPrice: false },
      ]);
    });

    test('return not found error when attempting to update non existing product', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
            updateProductCommerce(productId: $productId, commerce: $commerce) {
              _id
            }
          }
        `,
        variables: {
          productId: 'none-existing-id',
          commerce: {
            pricing: [
              {
                amount: 100,
                minQuantity: 0,
                isTaxable: true,
                isNetPrice: false,
                currencyCode: 'CHF',
                countryCode: 'CH',
              },
            ],
          },
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'ProductNotFoundError');
    });

    test('Keep amounts above 32 bits', async () => {
      const amount = Number.MAX_SAFE_INTEGER;
      const { data, errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
            updateProductCommerce(productId: $productId, commerce: $commerce) {
              ... on SimpleProduct {
                catalogPrice {
                  amount
                }
              }
            }
          }
        `,
        variables: {
          productId: SimpleProduct._id,
          commerce: {
            pricing: [
              { amount, isTaxable: true, isNetPrice: false, currencyCode: 'CHF', countryCode: 'CH' },
            ],
          },
        },
      });
      assert.ifError(errors?.[0]);
      assert.strictEqual(data.updateProductCommerce.catalogPrice.amount, amount);

      const { data: { productCatalogPrices } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query ProductCatalogPrices($productId: ID!) {
            productCatalogPrices(productId: $productId) {
              amount
            }
          }
        `,
        variables: { productId: SimpleProduct._id },
      });
      assert.deepStrictEqual(productCatalogPrices, [{ amount }]);
    });

    test('return error when passed invalid productId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
            updateProductCommerce(productId: $productId, commerce: $commerce) {
              _id
            }
          }
        `,
        variables: {
          productId: '',
          commerce: {
            pricing: [
              {
                amount: 100,
                minQuantity: 0,
                isTaxable: true,
                isNetPrice: false,
                currencyCode: 'CHF',
                countryCode: 'CH',
              },
            ],
          },
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });
  });

  test.describe('mutation.updateProductCommerce for anonymous user', async () => {
    test('return error', async () => {
      const graphqlAnonymousFetch = createAnonymousGraphqlFetch();
      const { errors } = await graphqlAnonymousFetch({
        query: /* GraphQL */ `
          mutation UpdateProductCommerce($productId: ID!, $commerce: UpdateProductCommerceInput!) {
            updateProductCommerce(productId: $productId, commerce: $commerce) {
              _id
            }
          }
        `,
        variables: {
          productId: SimpleProduct._id,
          commerce: {
            pricing: [
              {
                amount: 100,
                minQuantity: 0,
                isTaxable: true,
                isNetPrice: false,
                currencyCode: 'CHF',
                countryCode: 'CH',
              },
            ],
          },
        },
      });

      assert.strictEqual(errors[0].extensions?.code, 'NoPermissionError');
    });
  });
});
