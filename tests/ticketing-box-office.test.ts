import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setupDatabase, createLoggedInGraphqlFetch } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import seedTicketing, {
  ConcertEventId,
  GATE_TOKEN,
  ORGANIZER_A_GATE_TOKEN,
  TheaterEventId,
} from './seeds/ticketing.js';

const BoxOfficeProvider = {
  _id: 'box-office',
  adapterKey: 'shop.unchained.payment.box-office',
  type: 'GENERIC',
  configuration: [],
  created: new Date('2026-01-01T00:00:00.000Z'),
};

const ADD_ITEMS = /* GraphQL */ `
  mutation AddItems($orderId: ID, $items: [OrderItemInput!]!) {
    addMultipleCartProducts(orderId: $orderId, items: $items) {
      _id
      supportedPaymentProviders {
        _id
      }
      payment {
        provider {
          _id
        }
      }
    }
  }
`;

const UPDATE_CART = /* GraphQL */ `
  mutation UpdateCart(
    $orderId: ID
    $paymentProviderId: ID
    $contact: ContactInput
    $billingAddress: AddressInput
  ) {
    updateCart(
      orderId: $orderId
      paymentProviderId: $paymentProviderId
      contact: $contact
      billingAddress: $billingAddress
    ) {
      _id
      payment {
        provider {
          _id
        }
      }
    }
  }
`;

const CHECKOUT = /* GraphQL */ `
  mutation Checkout($orderId: ID) {
    checkoutCart(orderId: $orderId) {
      _id
      status
      contact {
        emailAddress
      }
      payment {
        status
        provider {
          _id
        }
      }
      items {
        tokens {
          _id
          tokenSerialNumber
          attendeeName
          user {
            _id
          }
        }
      }
    }
  }
`;

test.describe('Ticketing: box office', () => {
  let db;
  let customerFetch;
  let staffFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    await seedTicketing(db);
    await db.collection('payment-providers').insertOne({ ...BoxOfficeProvider });
    customerFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    staffFetch = createLoggedInGraphqlFetch(GATE_TOKEN);
  });

  test('customers never get the box office payment provider', async () => {
    const { data, errors } = await customerFetch({
      query: ADD_ITEMS,
      variables: { items: [{ productId: TheaterEventId, quantity: 1 }] },
    });
    assert.ifError(errors?.[0]);
    const cart = data.addMultipleCartProducts;
    assert.ok(cart.supportedPaymentProviders.length > 0);
    assert.ok(!cart.supportedPaymentProviders.some(({ _id }) => _id === BoxOfficeProvider._id));

    // Picking it anyway does not stick: the cart falls back to a supported provider
    const { data: updated } = await customerFetch({
      query: UPDATE_CART,
      variables: { orderId: cart._id, paymentProviderId: BoxOfficeProvider._id },
    });
    assert.notEqual(updated?.updateCart?.payment?.provider?._id, BoxOfficeProvider._id);
  });

  test('a scoped clerk only sees counter payment when every cart item belongs to their organizer', async () => {
    const clerk = createLoggedInGraphqlFetch(ORGANIZER_A_GATE_TOKEN);
    const add = (productId: string, orderId?: string) =>
      clerk({
        query: ADD_ITEMS,
        variables: { orderId, items: [{ productId, quantity: 1 }] },
      });
    const own = await add(ConcertEventId);
    assert.ifError(own.errors?.[0]);
    assert.ok(
      own.data.addMultipleCartProducts.supportedPaymentProviders.some(
        ({ _id }) => _id === BoxOfficeProvider._id,
      ),
    );
    const mixed = await add(TheaterEventId, own.data.addMultipleCartProducts._id);
    assert.ifError(mixed.errors?.[0]);
    assert.ok(
      !mixed.data.addMultipleCartProducts.supportedPaymentProviders.some(
        ({ _id }) => _id === BoxOfficeProvider._id,
      ),
    );
  });

  test('staff sell tickets paid at the counter, with attendee names per seat', async () => {
    const { data, errors } = await staffFetch({
      query: ADD_ITEMS,
      variables: {
        items: [
          {
            productId: ConcertEventId,
            quantity: 2,
            configuration: [{ key: 'attendees', value: 'Ada Lovelace, ' }],
          },
        ],
      },
    });
    assert.ifError(errors?.[0]);
    const cart = data.addMultipleCartProducts;
    // Box office first, so it is the default of a staff cart
    assert.equal(cart.supportedPaymentProviders[0]._id, BoxOfficeProvider._id);
    assert.equal(cart.payment.provider._id, BoxOfficeProvider._id);

    const { errors: updateErrors } = await staffFetch({
      query: UPDATE_CART,
      variables: {
        orderId: cart._id,
        paymentProviderId: BoxOfficeProvider._id,
        contact: { emailAddress: 'walk-in@unchained.local', telNumber: null },
        // Like the Box Office page: set on every sale, empty without buyer details
        billingAddress: { firstName: null, lastName: null },
      },
    });
    assert.ifError(updateErrors?.[0]);

    const { data: checkedOut, errors: checkoutErrors } = await staffFetch({
      query: CHECKOUT,
      variables: { orderId: cart._id },
    });
    assert.ifError(checkoutErrors?.[0]);
    const order = checkedOut.checkoutCart;
    assert.equal(order.status, 'CONFIRMED');
    assert.equal(order.payment.status, 'PAID');
    assert.equal(order.payment.provider._id, BoxOfficeProvider._id);
    assert.equal(order.contact.emailAddress, 'walk-in@unchained.local');

    const tickets = order.items
      .flatMap(({ tokens }) => tokens)
      .sort((a, b) => Number(a.tokenSerialNumber) - Number(b.tokenSerialNumber));
    assert.deepEqual(
      tickets.map(({ attendeeName, user }) => ({ attendeeName, userId: user._id })),
      [
        { attendeeName: 'Ada Lovelace', userId: 'gate-staff' },
        { attendeeName: null, userId: 'gate-staff' },
      ],
    );
  });

  test('a cancelled event is mailed to each walk-in, not to the operator', async () => {
    const { data } = await staffFetch({
      query: ADD_ITEMS,
      variables: { items: [{ productId: ConcertEventId, quantity: 1 }] },
    });
    const orderId = data.addMultipleCartProducts._id;
    await staffFetch({
      query: UPDATE_CART,
      variables: {
        orderId,
        paymentProviderId: BoxOfficeProvider._id,
        contact: { emailAddress: 'second-walk-in@unchained.local', telNumber: null },
        billingAddress: { firstName: null, lastName: null },
      },
    });
    assert.ifError((await staffFetch({ query: CHECKOUT, variables: { orderId } })).errors?.[0]);

    const { errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
      query: /* GraphQL */ `
        mutation CancelEvent($productId: ID!) {
          cancelEvent(productId: $productId)
        }
      `,
      variables: { productId: ConcertEventId },
    });
    assert.ifError(errors?.[0]);

    // The test platform turns the MESSAGE works into e-mails; failed ones are retried as copies
    let recipients = [];
    for (let attempt = 0; attempt < 50 && recipients.length < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const emails = await db
        .collection('work_queue')
        .find({ type: 'EMAIL', 'input.subject': /Event Cancelled/ })
        .toArray();
      recipients = [...new Set(emails.map(({ input }) => input.to))].sort();
    }
    assert.deepEqual(recipients, ['second-walk-in@unchained.local', 'walk-in@unchained.local']);
  });

  test('checkout with the box office provider is refused for customers', async () => {
    // Forced past the provider filter directly in the database: the adapter checks the permission itself
    const { data } = await customerFetch({
      query: ADD_ITEMS,
      variables: { items: [{ productId: TheaterEventId, quantity: 1 }] },
    });
    const orderId = data.addMultipleCartProducts._id;
    const order = await db.collection('orders').findOne({ _id: orderId });
    await db
      .collection('order_payments')
      .updateOne({ _id: order.paymentId }, { $set: { paymentProviderId: BoxOfficeProvider._id } });

    const { data: checkedOut, errors } = await customerFetch({
      query: CHECKOUT,
      variables: { orderId },
    });
    assert.ok(
      errors?.length || checkedOut?.checkoutCart?.payment?.provider?._id !== BoxOfficeProvider._id,
      'a customer order is never paid with the box office provider',
    );
    const payments = await db
      .collection('order_payments')
      .find({ orderId, paymentProviderId: BoxOfficeProvider._id, status: 'PAID' })
      .toArray();
    assert.equal(payments.length, 0);
  });

  test('the box office keeps selling after the online sale ended', async (t) => {
    const products = db.collection('products');
    await products.updateOne(
      { _id: TheaterEventId },
      { $set: { 'meta.saleRules': { salesEnd: new Date(Date.now() - 60_000) } } },
    );
    t.after(() => products.updateOne({ _id: TheaterEventId }, { $unset: { 'meta.saleRules': 1 } }));
    const items = [{ productId: TheaterEventId, quantity: 1 }];

    const online = await customerFetch({ query: ADD_ITEMS, variables: { items } });
    assert.equal(online.errors?.[0]?.extensions?.code, 'TicketSaleEndedError');

    const counter = await staffFetch({ query: ADD_ITEMS, variables: { items } });
    assert.ifError(counter.errors?.[0]);
  });
});
