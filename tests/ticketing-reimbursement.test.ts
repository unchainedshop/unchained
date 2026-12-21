import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import { configureOrdersModule, ordersSettings, OrderStatus } from '@unchainedshop/core-orders';
import { ticketingModules } from '@unchainedshop/ticketing';
import { ReimbursementCode } from '@unchainedshop/ticketing/pricing/discount-reimbursement-code';

// The reimbursement adapter runs against its own database of the run's MongoDB with stub discount
// code handlers, independent of the ticketing module of the shared test platform.
test('concurrent checkouts reserve voucher credit, and settled orders retain exact usage', async () => {
  const client = new MongoClient(process.env.MONGO_URL);
  try {
    await client.connect();
    const db = client.db('ticketing-credit');
    // Keep the process-wide order settings of the shared test platform (options reset them)
    const orders = await configureOrdersModule({ db, options: { ...ordersSettings } } as any);
    const passes = await ticketingModules.passes.configure({
      db,
      options: {
        discountCode: { generate: async () => 'voucher', verify: async () => 10000 },
      },
    } as any);
    const modules = { orders, passes } as any;
    const carts = ['first', 'second'].map((_id) => ({
      _id,
      status: null,
      currencyCode: 'CHF',
      userId: _id,
      calculation: [
        { category: 'DISCOUNTS', discountId: `${_id}-discount`, amount: -6001 },
        { category: 'TAXES', baseCategory: 'DISCOUNTS', discountId: `${_id}-discount`, amount: -450 },
      ],
    }));
    await db.collection<any>('orders').insertMany(carts);
    const discounts = carts.map((cart) => ({
      _id: `${cart._id}-discount`,
      orderId: cart._id,
      code: 'voucher',
      discountKey: ReimbursementCode.key,
      reservation: {},
    }));
    for (const discount of discounts) await orders.discounts.create(discount);
    const prepareCheckout = async (index: number) => {
      const actions = await ReimbursementCode.actions({
        context: {
          order: carts[index] as any,
          orderDiscount: discounts[index] as any,
          code: 'voucher',
          modules,
        },
      });
      return actions.reserveForCheckout!();
    };

    assert.equal(await passes.discountCodeUsageBalance('voucher'), 0);
    const results = await Promise.allSettled([prepareCheckout(0), prepareCheckout(1)]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const loser = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    assert.equal(loser.reason.extensions?.code, 'OrderDiscountCodeUsageLimitExceededError');
    assert.equal(await passes.discountCodeUsageBalance('voucher'), 6001 + 450);

    const winnerIndex = results.findIndex((r) => r.status === 'fulfilled');
    const winner = results[winnerIndex] as PromiseFulfilledResult<{ release: () => Promise<void> }>;
    // A failed payment releases the reservation and restores the full balance.
    await winner.value.release();
    assert.equal(await passes.discountCodeUsageBalance('voucher'), 0);

    const prepared = await prepareCheckout(winnerIndex);
    await db
      .collection<any>('orders')
      .updateOne({ _id: carts[winnerIndex]._id }, { $set: { status: OrderStatus.PENDING } });
    await prepared.release();
    assert.equal(await passes.discountCodeUsageBalance('voucher'), 6001 + 450);

    const otherCart = carts[1 - winnerIndex];
    const actions = await ReimbursementCode.actions({
      context: { order: otherCart as any, code: 'voucher', modules },
    });
    assert.deepEqual(
      actions.discountForPricingAdapterKey({
        pricingAdapterKey: 'shop.unchained.pricing.order-discount',
        calculationSheet: {} as any,
      }),
      { fixedRate: 10000 - 6001 - 450 },
    );
    await db
      .collection<any>('orders')
      .updateOne({ _id: carts[winnerIndex]._id }, { $set: { status: OrderStatus.REJECTED } });
    assert.equal(await passes.discountCodeUsageBalance('voucher'), 0);
  } finally {
    await client.close();
  }
});
