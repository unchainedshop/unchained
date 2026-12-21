import { setupDatabase, createLoggedInGraphqlFetch, disconnect, tokenCookieOf } from './helpers.js';
import {
  LeveledPricingProduct,
  SimpleProduct,
  SimpleProduct2,
  SimpleProductDraft,
} from './seeds/products.js';
import { ConfirmedOrder, SimplePosition } from './seeds/orders.js';
import assert from 'node:assert';
import test from 'node:test';

test.describe('Cart: Product Items', () => {
  let db;
  let graphqlFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch();
  });

  test.after(async () => {
    await disconnect();
  });

  test.describe('Mutation.addCartProduct', () => {
    test('add a product to the cart', async () => {
      const { data: { addCartProduct } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct(
            $productId: ID!
            $quantity: Int
            $configuration: [ProductConfigurationParameterInput!]
          ) {
            addCartProduct(productId: $productId, quantity: $quantity, configuration: $configuration) {
              _id
              quantity
              total {
                currencyCode
                amount
              }
              taxes: total(category: TAX) {
                currencyCode
                amount
              }
              product {
                _id
              }
              unitPrice {
                currencyCode
                amount
              }
              order {
                _id
              }
              configuration {
                key
                value
              }
            }
          }
        `,
        variables: {
          productId: SimpleProduct._id,
          quantity: 2,
          configuration: [{ key: 'length', value: '5' }],
        },
      });
      assert.partialDeepStrictEqual(addCartProduct, {
        quantity: 2,
        total: {
          currencyCode: 'CHF',
          amount: 20000,
        },
        taxes: {
          amount: 1499,
        },
        product: {
          _id: SimpleProduct._id,
        },
        order: {},
        configuration: [
          {
            key: 'length',
            value: '5',
          },
        ],
      });
    });

    test('add another product to the cart (with different config) should create new order item', async () => {
      const { data: { addCartProduct } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!) {
            addCartProduct(productId: $productId) {
              _id
              quantity
              order {
                _id
              }
            }
          }
        `,
        variables: {
          productId: SimpleProduct._id,
        },
      });
      assert.partialDeepStrictEqual(addCartProduct, {
        quantity: 1,
      });
    });

    test('return not found error when passed non existing productId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!) {
            addCartProduct(productId: $productId) {
              _id
              quantity
              order {
                _id
              }
            }
          }
        `,
        variables: {
          productId: 'non-existin-id',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'ProductNotFoundError');
    });

    test('return error when passed invalid productId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!) {
            addCartProduct(productId: $productId) {
              _id
              quantity
              order {
                _id
              }
            }
          }
        `,
        variables: {
          productId: '',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });

    test('refuse a product that is not active', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!) {
            addCartProduct(productId: $productId) {
              _id
            }
          }
        `,
        variables: { productId: SimpleProductDraft._id },
      });
      assert.strictEqual(errors?.[0]?.extensions?.code, 'ProductWrongStatusError');
    });
  });

  test.describe('Mutation.emptyCart', () => {
    test('clear the cart from items', async () => {
      const { data: { emptyCart } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation {
            emptyCart {
              _id
              items {
                _id
              }
            }
          }
        `,
      });

      assert.partialDeepStrictEqual(emptyCart, {
        items: [],
      });
    });

    test('return error if order is not mutable (confirmed)', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation emptyCart($orderId: ID!) {
            emptyCart(orderId: $orderId) {
              _id
              items {
                _id
              }
            }
          }
        `,
        variables: {
          orderId: ConfirmedOrder._id,
        },
      });

      assert.strictEqual(errors[0]?.extensions?.code, 'OrderWrongStatusError');
    });
  });

  test.describe('Mutation.addCartProduct catalog price calculation', () => {
    test('Should calculate order items total based on quantity using the product catalog price', async () => {
      const { data: { addCartProduct: firstTierPrice } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!, $quantity: Int) {
            addCartProduct(productId: $productId, quantity: $quantity) {
              _id
              quantity
              order {
                _id
                items {
                  quantity
                  _id
                  product {
                    _id
                    ... on SimpleProduct {
                      simulatedPrice(quantity: $quantity) {
                        isTaxable
                        isNetPrice
                        amount
                        currencyCode
                      }
                    }
                  }
                  total {
                    amount
                    currencyCode
                  }
                }
              }
              product {
                ... on SimpleProduct {
                  simulatedPrice {
                    isTaxable
                    isNetPrice
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        `,
        variables: {
          productId: LeveledPricingProduct._id,
          quantity: 2,
        },
      });

      assert.partialDeepStrictEqual(firstTierPrice?.order.items[0], {
        quantity: 2,
        total: { amount: 10000, currencyCode: 'CHF' },
        product: {
          _id: 'leveled-pricing-product',
          simulatedPrice: {
            isTaxable: false,
            isNetPrice: false,
            amount: 5000,
            currencyCode: 'CHF',
          },
        },
      });

      const { data: { addCartProduct: secondTierPrice } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!, $quantity: Int) {
            addCartProduct(productId: $productId, quantity: $quantity) {
              _id
              quantity
              order {
                _id
                items {
                  quantity
                  _id
                  product {
                    _id
                    ... on SimpleProduct {
                      simulatedPrice(quantity: 3) {
                        isTaxable
                        isNetPrice
                        amount
                        currencyCode
                      }
                    }
                  }
                  total {
                    amount
                    currencyCode
                  }
                }
              }
              product {
                ... on SimpleProduct {
                  simulatedPrice {
                    isTaxable
                    isNetPrice
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        `,
        variables: {
          productId: LeveledPricingProduct._id,
          quantity: 1,
        },
      });

      assert.partialDeepStrictEqual(secondTierPrice?.order.items[0], {
        quantity: 3,
        total: { amount: 6000, currencyCode: 'CHF' },
        product: {
          _id: 'leveled-pricing-product',
          simulatedPrice: {
            isTaxable: false,
            isNetPrice: false,
            amount: 2000,
            currencyCode: 'CHF',
          },
        },
      });

      const { data: { addCartProduct: defaultTierPrice } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addCartProduct($productId: ID!, $quantity: Int) {
            addCartProduct(productId: $productId, quantity: $quantity) {
              _id
              quantity
              order {
                _id
                items {
                  quantity
                  _id
                  product {
                    _id
                    ... on SimpleProduct {
                      simulatedPrice(quantity: 4) {
                        isTaxable
                        isNetPrice
                        amount
                        currencyCode
                      }
                    }
                  }
                  total {
                    amount
                    currencyCode
                  }
                }
              }
              product {
                ... on SimpleProduct {
                  simulatedPrice {
                    isTaxable
                    isNetPrice
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
        `,
        variables: {
          productId: LeveledPricingProduct._id,
          quantity: 1,
        },
      });
      assert.partialDeepStrictEqual(defaultTierPrice?.order.items[0], {
        quantity: 4,
        total: { amount: 40000, currencyCode: 'CHF' },
        product: {
          _id: 'leveled-pricing-product',
          simulatedPrice: {
            isTaxable: false,
            isNetPrice: false,
            amount: 10000,
            currencyCode: 'CHF',
          },
        },
      });
    });
  });

  test.describe('Mutation.addMultipleCartProducts', () => {
    test('add multiple products to the cart', async () => {
      const { data: { addMultipleCartProducts } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addMultipleCartProducts($items: [OrderItemInput!]!) {
            addMultipleCartProducts(items: $items) {
              _id
              items {
                _id
                quantity
                product {
                  _id
                }
                configuration {
                  key
                  value
                }
              }
            }
          }
        `,
        variables: {
          items: [
            {
              productId: SimpleProduct._id,
              quantity: 2,
              configuration: [{ key: 'height', value: '5' }],
            },
            {
              productId: SimpleProduct._id,
              quantity: 2,
              configuration: [{ key: 'height', value: '5' }],
            },
          ],
        },
      });
      assert.partialDeepStrictEqual(addMultipleCartProducts.items.pop(), {
        quantity: 4,
        product: {
          _id: SimpleProduct._id,
        },
        configuration: [
          {
            key: 'height',
            value: '5',
          },
        ],
      });
    });

    test('failed adds create no cart', async () => {
      const { headers } = await createLoggedInGraphqlFetch(null)({
        query: 'mutation { loginAsGuest { _id } }',
      });
      const guestFetch = createLoggedInGraphqlFetch(`Bearer ${tokenCookieOf(headers)}`);
      for (const [item, code] of [
        [{ productId: 'non-existing-id', quantity: 1 }, 'ProductNotFoundError'],
        [{ productId: SimpleProduct._id, quantity: 0 }, 'OrderQuantityTooLowError'],
      ]) {
        for (const query of [
          'mutation ($productId: ID!, $quantity: Int) { addCartProduct(productId: $productId, quantity: $quantity) { _id } }',
          'mutation ($items: [OrderItemInput!]!) { addMultipleCartProducts(items: $items) { _id } }',
        ]) {
          const { errors } = await guestFetch({ query, variables: { ...item, items: [item] } });
          assert.strictEqual(errors?.[0]?.extensions?.code, code);
        }
      }
      const { data } = await guestFetch({ query: '{ me { cart { _id } } }' });
      assert.strictEqual(data.me.cart, null);
    });
    test('add nothing when one of the products cannot be added', async () => {
      const cartItems = async () => {
        const { data: { me } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            query {
              me {
                cart {
                  items {
                    quantity
                    product {
                      _id
                    }
                  }
                }
              }
            }
          `,
        });
        return me.cart.items.map((item) => [item.product._id, item.quantity]);
      };
      const before = await cartItems();

      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation addMultipleCartProducts($items: [OrderItemInput!]!) {
            addMultipleCartProducts(items: $items) {
              _id
            }
          }
        `,
        variables: {
          items: [
            { productId: SimpleProduct2._id, quantity: 1 },
            { productId: SimpleProductDraft._id, quantity: 1 },
          ],
        },
      });
      assert.strictEqual(errors?.[0]?.extensions?.code, 'ProductWrongStatusError');
      assert.deepStrictEqual(await cartItems(), before);
    });

    test('adds nothing when one of the products sold out', async () => {
      await db.collection('products').insertMany(
        ['cart-ticket', 'cart-sold-out-ticket'].map((_id, index) => ({
          ...SimpleProduct,
          _id,
          slugs: [_id],
          type: 'TOKENIZED_PRODUCT',
          tokenization: { contractStandard: 'ERC721', supply: index ? 1 : 10 },
        })),
      );
      const { headers } = await createLoggedInGraphqlFetch(null)({
        query: 'mutation { loginAsGuest { _id } }',
      });
      const guestFetch = createLoggedInGraphqlFetch(`Bearer ${tokenCookieOf(headers)}`);

      const { errors } = await guestFetch({
        query:
          'mutation ($items: [OrderItemInput!]!) { addMultipleCartProducts(items: $items) { _id } }',
        variables: {
          items: [
            { productId: 'cart-ticket', quantity: 1 },
            { productId: 'cart-sold-out-ticket', quantity: 2 },
          ],
        },
      });
      assert.strictEqual(errors?.[0]?.extensions?.code, 'ProductSoldOutError');
      const { data } = await guestFetch({ query: '{ me { cart { items { _id } } } }' });
      assert.deepStrictEqual(data.me.cart.items, []);
      const { reservations } = await db.collection('token_reservations').findOne({ _id: 'cart-ticket' });
      assert.deepStrictEqual(reservations, []);
    });
  });

  test.describe('Mutation.updateCartItem', () => {
    test('update a cart item', async () => {
      const { data: { updateCartItem } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation updateCartItem($itemId: ID!, $configuration: [ProductConfigurationParameterInput!]) {
            updateCartItem(itemId: $itemId, quantity: 10, configuration: $configuration) {
              _id
              quantity
              product {
                _id
              }
              configuration {
                key
                value
              }
            }
          }
        `,
        variables: {
          itemId: SimplePosition._id,
          configuration: [
            {
              key: 'height',
              value: '5',
            },
          ],
        },
      });
      assert.deepStrictEqual(updateCartItem, {
        _id: SimplePosition._id,
        quantity: 10,
        product: {
          _id: SimpleProduct._id,
        },
        configuration: [
          {
            key: 'height',
            value: '5',
          },
        ],
      });
    });

    test('return error when passed invalid itemId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation updateCartItem($itemId: ID!, $configuration: [ProductConfigurationParameterInput!]) {
            updateCartItem(itemId: $itemId, quantity: 10, configuration: $configuration) {
              _id
            }
          }
        `,
        variables: {
          itemId: '',
          configuration: [
            {
              key: 'height',
              value: '5',
            },
          ],
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });

    test('return not found error when passed non existing itemId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation updateCartItem($itemId: ID!, $configuration: [ProductConfigurationParameterInput!]) {
            updateCartItem(itemId: $itemId, quantity: 10, configuration: $configuration) {
              _id
            }
          }
        `,
        variables: {
          itemId: 'non-existing',
          configuration: [
            {
              key: 'height',
              value: '5',
            },
          ],
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'OrderItemNotFoundError');
    });
  });

  test.describe('Mutation.removeCartItem', () => {
    test('remove a cart item', async () => {
      const { data: { removeCartItem } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation removeCartItem($itemId: ID!) {
            removeCartItem(itemId: $itemId) {
              _id
              product {
                _id
              }
            }
          }
        `,
        variables: {
          itemId: SimplePosition._id,
        },
      });
      assert.deepStrictEqual(removeCartItem, {
        _id: SimplePosition._id,
        product: {
          _id: SimpleProduct._id,
        },
      });
    });

    test('return not found error when passed non existing itemId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation removeCartItem($itemId: ID!) {
            removeCartItem(itemId: $itemId) {
              _id
              product {
                _id
              }
            }
          }
        `,
        variables: {
          itemId: 'non-existing-id',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'OrderItemNotFoundError');
    });

    test('return error when passed invalid itemId', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation removeCartItem($itemId: ID!) {
            removeCartItem(itemId: $itemId) {
              _id
              product {
                _id
              }
            }
          }
        `,
        variables: {
          itemId: '',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'InvalidIdError');
    });
  });
});
