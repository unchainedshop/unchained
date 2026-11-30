import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import updateProductTokenization from './updateProductTokenization.ts';

const contextWith = (updateProduct: (...args: any[]) => Promise<unknown>) =>
  ({
    modules: {
      products: {
        findProduct: async () => ({
          _id: 'product',
          type: 'TOKENIZED_PRODUCT',
          tokenization: {
            contractAddress: '0x0',
            contractStandard: 'ERC721',
            tokenId: '0',
            supply: 100,
            ercMetadataProperties: { color: 'blue' },
          },
        }),
      },
    },
    services: { products: { updateProduct } },
  }) as any;

describe('updateProductTokenization resolver', () => {
  it('replaces the tokenization as a whole, like the other product configurations', async () => {
    const updateProduct = mock.fn(async () => 'product');

    await updateProductTokenization(
      null as never,
      { productId: 'product', tokenization: { contractStandard: 'ERC721', supply: 80 } as any },
      contextWith(updateProduct),
    );

    assert.deepEqual(updateProduct.mock.calls[0].arguments, [
      'product',
      { tokenization: { contractStandard: 'ERC721', supply: 80 } },
    ]);
  });

  it('refuses a supply below the units that are sold or reserved', async () => {
    const updateProduct = async () => {
      throw Object.assign(new Error('below'), {
        name: 'ProductSupplyBelowReservedError',
        details: { productId: 'product', supply: 2, reserved: 3 },
      });
    };

    await assert.rejects(
      updateProductTokenization(
        null as never,
        { productId: 'product', tokenization: { contractStandard: 'ERC721', supply: 2 } as any },
        contextWith(updateProduct),
      ),
      (error: any) =>
        error.extensions?.code === 'ProductSupplyBelowReservedError' && error.extensions?.reserved === 3,
    );
  });
});
