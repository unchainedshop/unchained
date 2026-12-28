import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DeliveryDirector } from '@unchainedshop/core';
import { setupDatabase, createLoggedInGraphqlFetch, getServerBaseUrl } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import seedTicketing, { TheaterEventId, buyTickets } from './seeds/ticketing.js';

const orderTool = async (action: string, args: Record<string, unknown>) => {
  const response = await fetch(`${getServerBaseUrl()}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: ADMIN_TOKEN,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'order_management', arguments: { action, ...args } },
    }),
  });
  const body = await response.text();
  const message = response.headers.get('content-type')?.includes('text/event-stream')
    ? body
        .split('\n')
        .findLast((line) => line.startsWith('data:'))!
        .slice(5)
    : body;
  return JSON.parse(message).result;
};

const ORDER_DELIVERY = /* GraphQL */ `
  query OrderDelivery($orderId: ID!) {
    order(orderId: $orderId) {
      _id
      status
      delivery {
        status
      }
    }
  }
`;

const ORDERS_BY_STATUS = /* GraphQL */ `
  query OrdersByStatus($paymentStatus: [OrderPaymentStatus!], $deliveryStatus: [OrderDeliveryStatus!]) {
    orders(paymentStatus: $paymentStatus, deliveryStatus: $deliveryStatus, limit: 100) {
      _id
    }
    ordersCount(paymentStatus: $paymentStatus, deliveryStatus: $deliveryStatus)
  }
`;

const DELIVER_ORDER = /* GraphQL */ `
  mutation DeliverOrder($orderId: ID!) {
    deliverOrder(orderId: $orderId) {
      _id
      status
      delivery {
        status
      }
    }
  }
`;

const PAY_ORDER = /* GraphQL */ `
  mutation PayOrder($orderId: ID!) {
    payOrder(orderId: $orderId) {
      _id
    }
  }
`;

test.describe('Order delivery failures', () => {
  let userFetch;
  let adminFetch;
  let orderId: string;

  const sendWith = (t, send: () => Promise<unknown>) => {
    const { actions } = DeliveryDirector;
    const mock = t.mock.fn(send);
    t.mock.method(DeliveryDirector, 'actions', async (...args: Parameters<typeof actions>) => ({
      ...(await actions(...args)),
      send: mock,
    }));
    return mock;
  };

  const failingDelivery = (t, message: string) =>
    sendWith(t, async () => {
      throw new Error(message);
    });

  const deliveryOf = async (id: string) => {
    const { data, errors } = await adminFetch({ query: ORDER_DELIVERY, variables: { orderId: id } });
    assert.ifError(errors?.[0]);
    return data.order;
  };

  test.before(async () => {
    const [db] = await setupDatabase();
    await seedTicketing(db);
    userFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    adminFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test('a failing delivery leaves the order confirmed with its tickets', async (t) => {
    const send = failingDelivery(t, 'Logistics down');
    const { order, tickets } = await buyTickets(userFetch, {
      orderNumber: 'delivery-fails',
      positions: [{ productId: TheaterEventId, quantity: 1 }],
    });
    orderId = order._id;

    assert.equal(tickets.length, 1);
    assert.equal(send.mock.callCount(), 1);
    assert.deepEqual(await deliveryOf(orderId), {
      _id: orderId,
      status: 'CONFIRMED',
      delivery: { status: 'FAILED' },
    });
  });

  test('orders and ordersCount filter by payment and delivery status', async () => {
    const ordersBy = async (variables: Record<string, string[]>) => {
      const { data, errors } = await adminFetch({ query: ORDERS_BY_STATUS, variables });
      assert.ifError(errors?.[0]);
      return data;
    };

    assert.deepEqual(await ordersBy({ deliveryStatus: ['FAILED'] }), {
      orders: [{ _id: orderId }],
      ordersCount: 1,
    });
    assert.deepEqual(await ordersBy({ deliveryStatus: ['FAILED'], paymentStatus: ['OPEN'] }), {
      orders: [{ _id: orderId }],
      ordersCount: 1,
    });
    assert.deepEqual(await ordersBy({ deliveryStatus: ['FAILED'], paymentStatus: ['PAID'] }), {
      orders: [],
      ordersCount: 0,
    });

    const open = await ordersBy({ deliveryStatus: ['OPEN'] });
    assert.ok(open.orders.length > 0);
    assert.ok(open.orders.every(({ _id }) => _id !== orderId));
  });

  test('deliverOrder answers the error of a delivery that fails again', async (t) => {
    failingDelivery(t, 'Logistics still down');
    const { errors } = await adminFetch({ query: DELIVER_ORDER, variables: { orderId } });

    assert.equal(errors?.[0]?.message, 'The delivery could not be sent');
    assert.deepEqual(errors?.[0]?.extensions, {
      code: 'OrderDeliveryFailedError',
      detailMessage: 'Logistics still down',
    });
    assert.equal((await deliveryOf(orderId)).delivery.status, 'FAILED');
  });

  test('MCP filters and delivers the same way', async (t) => {
    const listed = await orderTool('LIST', { paymentStatus: ['OPEN'], deliveryStatus: ['FAILED'] });
    assert.deepEqual(
      JSON.parse(listed.content[0].text).data.orders.map(({ _id }) => _id),
      [orderId],
    );

    failingDelivery(t, 'Logistics still down');
    const delivered = await orderTool('DELIVER_ORDER', { orderId });
    assert.equal(delivered.isError, true);
    assert.equal(
      delivered.content[0].text,
      'Error in deliver_order: The delivery could not be sent: Logistics still down',
    );
  });

  test('deliverOrder sends a failed delivery again and fulfils the paid order', async (t) => {
    const send = sendWith(t, async () => ({ trackingNumber: '42' }));
    const paid = await adminFetch({ query: PAY_ORDER, variables: { orderId } });
    assert.ifError(paid.errors?.[0]);
    assert.equal(send.mock.callCount(), 0);

    const { data, errors } = await adminFetch({ query: DELIVER_ORDER, variables: { orderId } });
    assert.ifError(errors?.[0]);
    assert.equal(send.mock.callCount(), 1);
    assert.deepEqual(data.deliverOrder, {
      _id: orderId,
      status: 'FULFILLED',
      delivery: { status: 'DELIVERED' },
    });
  });

  test('a delivery the adapter accepts for later is open again', async (t) => {
    failingDelivery(t, 'Logistics down');
    const { order } = await buyTickets(userFetch, {
      orderNumber: 'delivery-fails-then-queues',
      positions: [{ productId: TheaterEventId, quantity: 1 }],
    });
    t.mock.restoreAll();
    sendWith(t, async () => false);

    const { data, errors } = await adminFetch({
      query: DELIVER_ORDER,
      variables: { orderId: order._id },
    });
    assert.ifError(errors?.[0]);
    assert.deepEqual(data.deliverOrder, {
      _id: order._id,
      status: 'CONFIRMED',
      delivery: { status: 'OPEN' },
    });
  });
});
