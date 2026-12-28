import assert from 'node:assert';
import { describe, it, mock } from 'node:test';
import { configureOrdersModuleQueries } from './configureOrdersModule-queries.ts';

describe('configureOrdersModuleQueries', () => {
  it('applies pagination options to text searches', async () => {
    const toArray = mock.fn(async () => []);
    const find = mock.fn(() => ({ toArray }));
    const queries = configureOrdersModuleQueries({
      Orders: { find } as any,
    });

    await queries.findOrders({ queryString: 'needle', limit: 5, offset: 10 });

    assert.strictEqual(find.mock.calls.length, 1);
    assert.deepStrictEqual(find.mock.calls[0].arguments[1], {
      skip: 10,
      limit: 5,
      sort: { score: { $meta: 'textScore' } },
      projection: { score: { $meta: 'textScore' } },
    });
    assert.strictEqual(toArray.mock.calls.length, 1);
  });

  it('applies options when there is no queryString', async () => {
    const toArray = mock.fn(async () => []);
    const find = mock.fn(() => ({ toArray }));
    const queries = configureOrdersModuleQueries({
      Orders: { find } as any,
    });

    await queries.findOrders(
      { limit: 5, offset: 10 },
      { projection: { _id: 1 }, sort: undefined, skip: undefined, limit: undefined },
    );

    assert.strictEqual(find.mock.calls.length, 1);
    const options = find.mock.calls[0].arguments[1];
    assert.equal(options.skip, 10);
    assert.equal(options.limit, 5);
    assert.deepStrictEqual(options.sort, { created: -1 });
    assert.deepStrictEqual(options.projection, { _id: 1 });
    assert.strictEqual(toArray.mock.calls.length, 1);
  });

  it('narrows orders to the payments and deliveries matching the filters', async () => {
    const countDocuments = mock.fn(async () => 0);
    const queries = configureOrdersModuleQueries({
      Orders: { countDocuments } as any,
      payments: { findOrderPayments: async () => [{ _id: 'payment-id' }] } as any,
      deliveries: { findDeliveries: async () => [] } as any,
    });

    await queries.count({ paymentStatus: ['OPEN'], deliveryStatus: ['FAILED'] });

    assert.deepStrictEqual(countDocuments.mock.calls[0].arguments[0], {
      status: { $ne: null },
      paymentId: { $in: ['payment-id'] },
      deliveryId: { $in: [] },
    });
  });
});
