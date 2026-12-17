import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { MessagingDirector } from '@unchainedshop/core';
import { RendererTypes } from '@unchainedshop/ticketing';
import { warehousingSettings } from '@unchainedshop/core-warehousing';
import { registerRenderer } from '@unchainedshop/ticketing/lib/template-registry.js';
import {
  setupDatabase,
  createAnonymousGraphqlFetch,
  createLoggedInGraphqlFetch,
  getServerBaseUrl,
} from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import { PrePaidPaymentProvider, SimplePaymentProvider } from './seeds/payments.js';
import { getTestPlatform } from './setup.js';
import seedTicketing, {
  ConcertEventId,
  GATE_TOKEN,
  TheaterEventId,
  TicketIssuerProvider,
  buyTickets,
  waitForEvents,
} from './seeds/ticketing.js';

const ADD_TICKETS = /* GraphQL */ `
  mutation AddTickets($orderId: ID, $productId: ID!, $quantity: Int) {
    addCartProduct(orderId: $orderId, productId: $productId, quantity: $quantity) {
      _id
      quantity
    }
  }
`;

const ORDER_MAGIC_KEY = /* GraphQL */ `
  query OrderMagicKey($orderId: ID!, $variant: String) {
    order(orderId: $orderId) {
      _id
      magicKey
      ticketsPdfUrl(variant: $variant)
    }
  }
`;

test.describe('Ticketing: checkout', () => {
  let db;
  let userFetch;
  let adminFetch;

  const createCart = async (orderNumber: string) => {
    const { data, errors } = await userFetch({
      query: /* GraphQL */ `
        mutation CreateCart($orderNumber: String!) {
          createCart(orderNumber: $orderNumber) {
            _id
          }
        }
      `,
      variables: { orderNumber },
    });
    assert.ifError(errors?.[0]);
    return data.createCart._id as string;
  };

  const addTickets = (orderId: string, productId: string, quantity: number) =>
    userFetch({ query: ADD_TICKETS, variables: { orderId, productId, quantity } });

  const insertLastSeatEvent = async (productId: string) => {
    const theater = await db.collection('products').findOne({ _id: TheaterEventId });
    await db.collection('products').insertOne({
      ...theater,
      _id: productId,
      tokenization: { ...theater.tokenization, supply: 1 },
    });
  };

  const prepareCheckout = async (cartId: string, paymentProviderId = SimplePaymentProvider._id) => {
    const { errors } = await userFetch({
      query: /* GraphQL */ `
        mutation PrepareCheckout($orderId: ID, $paymentProviderId: ID) {
          updateCart(
            orderId: $orderId
            paymentProviderId: $paymentProviderId
            contact: { emailAddress: "buyer@unchained.local" }
            billingAddress: { firstName: "Ada", lastName: "Lovelace", countryCode: "CH" }
          ) {
            _id
          }
        }
      `,
      variables: { orderId: cartId, paymentProviderId },
    });
    assert.ifError(errors?.[0]);
  };

  const prepareTicketCheckout = async (
    orderNumber: string,
    productId: string,
    paymentProviderId?: string,
  ) => {
    const cartId = await createCart(orderNumber);
    assert.ifError((await addTickets(cartId, productId, 1)).errors?.[0]);
    await prepareCheckout(cartId, paymentProviderId);
    return cartId;
  };

  const checkoutTicketCart = (orderId: string) =>
    userFetch({
      query: /* GraphQL */ `
        mutation Checkout($orderId: ID) {
          checkoutCart(orderId: $orderId) {
            status
          }
        }
      `,
      variables: { orderId },
    });

  const availableOf = async (productId: string) => {
    const { data, errors } = await adminFetch({
      query: /* GraphQL */ `
        query Available($productId: ID!) {
          product(productId: $productId) {
            ... on TokenizedProduct {
              event {
                available
              }
            }
          }
        }
      `,
      variables: { productId },
    });
    assert.ifError(errors?.[0]);
    return data.product.event.available;
  };

  test.before(async () => {
    [db] = await setupDatabase();
    await seedTicketing(db);
    userFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    adminFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test('checkout issues one ticket per seat with serials and the attendee names of the order', async () => {
    const { order, tickets } = await buyTickets(userFetch, {
      orderNumber: 'tickets-attendees',
      positions: [{ productId: ConcertEventId, quantity: 2 }],
      attendees: ['Ada Lovelace', 'Alan Turing'],
    });

    const bySerial = [...tickets].sort(
      (a, b) => Number(a.tokenSerialNumber) - Number(b.tokenSerialNumber),
    );
    assert.deepEqual(
      bySerial.map(({ tokenSerialNumber, quantity, attendeeName, ticketStatus }) => ({
        tokenSerialNumber,
        quantity,
        attendeeName,
        ticketStatus,
      })),
      [
        { tokenSerialNumber: '1', quantity: 1, attendeeName: 'Ada Lovelace', ticketStatus: 'VALID' },
        { tokenSerialNumber: '2', quantity: 1, attendeeName: 'Alan Turing', ticketStatus: 'VALID' },
      ],
    );
    assert.ok(
      tickets.every(({ user, product }) => user._id === 'user' && product._id === ConcertEventId),
    );

    // Exactly one VIRTUAL provider issues tickets, and each ticket references its order
    const stored = await db.collection('token_surrogates').find({ productId: ConcertEventId }).toArray();
    assert.equal(stored.length, 2);
    assert.ok(stored.every(({ meta }) => meta.orderId === order._id));
    assert.ok(stored.every(({ contractAddress, chainId }) => !contractAddress && !chainId));
  });

  test('tickets without attendee names have no attendeeName, serials continue', async () => {
    const { tickets } = await buyTickets(userFetch, {
      orderNumber: 'tickets-anonymous',
      positions: [{ productId: ConcertEventId, quantity: 1 }],
    });
    assert.equal(tickets.length, 1);
    assert.equal(tickets[0].tokenSerialNumber, '3');
    assert.equal(tickets[0].attendeeName, null);
  });

  const reservedUntilOf = async (orderId: string) => {
    const { data, errors } = await userFetch({
      query: `query ReservedUntil($orderId: ID!) { order(orderId: $orderId) { reservedUntil } }`,
      variables: { orderId },
    });
    assert.ifError(errors?.[0]);
    return data.order.reservedUntil;
  };

  const expireReservation = (productId: string, orderId: string) =>
    db
      .collection('token_reservations')
      .updateOne(
        { _id: productId, 'reservations.orderId': orderId },
        { $set: { 'reservations.$.expires': new Date(Date.now() - 1000) } },
      );

  test('carts reserve tickets until the reservation expires', async () => {
    // Supply 5, three tickets sold by the tests above
    const cartId = await createCart('tickets-supply');
    assert.ifError((await addTickets(cartId, ConcertEventId, 1)).errors?.[0]);
    const reservedUntil = new Date(await reservedUntilOf(cartId));
    assert.ok(reservedUntil.getTime() > Date.now() + 9 * 60_000, 'the storefront can count down');
    assert.equal(await availableOf(ConcertEventId), 1, 'sold and reserved tickets count');
    const soldOut = await addTickets(cartId, ConcertEventId, 2);
    assert.equal(soldOut.errors?.[0]?.extensions?.code, 'ProductSoldOutError');
    assert.equal(soldOut.errors?.[0]?.extensions?.available, 1);

    const otherCartId = await prepareTicketCheckout('tickets-supply-other', ConcertEventId);
    assert.equal(await availableOf(ConcertEventId), 0);
    await expireReservation(ConcertEventId, otherCartId);
    assert.equal(await availableOf(ConcertEventId), 1, 'an expired reservation frees its seat');
    assert.ifError((await addTickets(cartId, ConcertEventId, 1)).errors?.[0]);
    const { errors: checkoutErrors } = await checkoutTicketCart(otherCartId);
    assert.equal(checkoutErrors?.[0]?.extensions?.code, 'OrderCheckoutError');
    assert.equal(checkoutErrors?.[0]?.extensions?.detailCode, 'ProductSoldOutError');

    const ticket = await db.collection('token_surrogates').findOne({ productId: ConcertEventId });
    const { errors } = await adminFetch({
      query: `mutation Cancel($tokenId: ID!) { cancelTicket(tokenId: $tokenId) { _id } }`,
      variables: { tokenId: ticket._id },
    });
    assert.ifError(errors?.[0]);
    assert.equal(await availableOf(ConcertEventId), 1, 'a cancelled ticket frees its seat');
    assert.equal((await checkoutTicketCart(otherCartId)).data?.checkoutCart?.status, 'CONFIRMED');
    assert.equal(await reservedUntilOf(otherCartId), null, 'a placed order has nothing left to expire');

    const theater = await db.collection('products').findOne({ _id: TheaterEventId });
    await db.collection('products').insertOne({
      ...theater,
      _id: 'ticket-event-uncapped',
      tokenization: { ...theater.tokenization, supply: null },
    });
    assert.equal(await availableOf('ticket-event-uncapped'), null, 'no capacity, no limit');
  });

  test('concurrent carts reserve the last seat once, and its holder checks out', async () => {
    await insertLastSeatEvent('ticket-event-last-seat');
    const cartIds = await Promise.all(['last-seat-1', 'last-seat-2', 'last-seat-3'].map(createCart));
    const added = await Promise.all(
      cartIds.map((cartId) => addTickets(cartId, 'ticket-event-last-seat', 1)),
    );
    assert.deepEqual(added.map(({ errors }) => errors?.[0]?.extensions?.code ?? 'RESERVED').toSorted(), [
      'ProductSoldOutError',
      'ProductSoldOutError',
      'RESERVED',
    ]);

    const holderId = cartIds[added.findIndex(({ errors }) => !errors)];
    await prepareCheckout(holderId);
    assert.equal((await checkoutTicketCart(holderId)).data?.checkoutCart?.status, 'CONFIRMED');
  });

  test('a pending order keeps its seat until it is rejected', async () => {
    await insertLastSeatEvent('ticket-event-pending');
    const pendingId = await prepareTicketCheckout(
      'pending-seat',
      'ticket-event-pending',
      PrePaidPaymentProvider._id,
    );
    assert.equal((await checkoutTicketCart(pendingId)).data?.checkoutCart?.status, 'PENDING');
    const reservations = await db
      .collection('token_reservations')
      .findOne({ _id: 'ticket-event-pending' });
    assert.deepEqual(
      reservations.reservations.map(({ orderId, quantity, expires }) => ({
        orderId,
        quantity,
        expires,
      })),
      [{ orderId: pendingId, quantity: 1, expires: null }],
    );

    const cartId = await createCart('pending-seat-next');
    const soldOut = await addTickets(cartId, 'ticket-event-pending', 1);
    assert.equal(soldOut.errors?.[0]?.extensions?.code, 'ProductSoldOutError');
    const { errors } = await adminFetch({
      query: `mutation Reject($orderId: ID!) { rejectOrder(orderId: $orderId) { status } }`,
      variables: { orderId: pendingId },
    });
    assert.ifError(errors?.[0]);
    assert.ifError((await addTickets(cartId, 'ticket-event-pending', 1)).errors?.[0]);
  });

  test('the token tab cannot lower the supply below the sold and reserved tickets', async () => {
    const setSupply = (supply: number) =>
      adminFetch({
        query: /* GraphQL */ `
          mutation Supply($productId: ID!, $supply: Int!) {
            updateProductTokenization(
              productId: $productId
              tokenization: { contractStandard: ERC721, supply: $supply }
            ) {
              _id
            }
          }
        `,
        variables: { productId: ConcertEventId, supply },
      });
    assert.equal(await availableOf(ConcertEventId), 0);
    const refused = await setSupply(4);
    assert.equal(refused.errors?.[0]?.extensions?.code, 'ProductSupplyBelowReservedError');
    assert.ifError((await setSupply(7)).errors?.[0]);
    assert.equal(await availableOf(ConcertEventId), 2);
  });

  test('reservations a crash left behind follow their order when an instance boots', async () => {
    const productId = 'ticket-event-reconcile';
    const placed = (orderId: string, quantity: number, minutesAgo = 5) => ({
      orderId,
      quantity,
      expires: null,
      updated: new Date(Date.now() - minutesAgo * 60_000),
    });
    await db.collection('orders').insertMany([
      { _id: 'reconcile-cart', status: null },
      { _id: 'reconcile-checkout', status: null },
      { _id: 'reconcile-pending', status: 'PENDING' },
      { _id: 'reconcile-confirmed', status: 'CONFIRMED' },
      { _id: 'reconcile-rejected', status: 'REJECTED' },
    ]);
    await db.collection('token_reservations').insertOne({
      _id: productId,
      sold: 1,
      reservations: [
        placed('reconcile-cart', 1),
        placed('reconcile-checkout', 1, 0),
        placed('reconcile-pending', 2),
        placed('reconcile-confirmed', 3),
        placed('reconcile-rejected', 4),
        placed('reconcile-deleted', 5),
      ],
    });

    await getTestPlatform().unchainedAPI.services.warehousing.reconcileTokenReservations();

    const { sold, reservations } = await db.collection('token_reservations').findOne({ _id: productId });
    assert.equal(sold, 4, 'the confirmed order sold its units');
    assert.deepEqual(
      reservations.map(({ orderId, expires }) => [orderId, expires === null ? 'never' : 'expires']),
      [
        ['reconcile-cart', 'expires'],
        ['reconcile-checkout', 'never'],
        ['reconcile-pending', 'never'],
      ],
    );
  });

  test('a cancelled event is not sold', async () => {
    await db
      .collection('products')
      .updateOne({ _id: TheaterEventId }, { $set: { 'meta.cancelled': true } });
    try {
      const cartId = await createCart('tickets-cancelled-event');
      const { errors } = await addTickets(cartId, TheaterEventId, 1);
      assert.equal(errors?.[0]?.extensions?.code, 'TicketEventCancelledError');
    } finally {
      await db
        .collection('products')
        .updateOne({ _id: TheaterEventId }, { $unset: { 'meta.cancelled': 1 } });
    }
  });

  test('the built-in sale rules (product.meta.saleRules)', async () => {
    const cartId = await createCart('tickets-sale-rules');
    const setSaleRules = (saleRules) =>
      db
        .collection('products')
        .updateOne({ _id: TheaterEventId }, { $set: { 'meta.saleRules': saleRules } });
    const day = 24 * 60 * 60 * 1000;
    try {
      await setSaleRules({ onSale: false });
      let result = await addTickets(cartId, TheaterEventId, 1);
      assert.equal(result.errors?.[0]?.extensions?.code, 'TicketNotOnSaleError');

      await setSaleRules({ salesStart: new Date(Date.now() + day).toISOString() });
      result = await addTickets(cartId, TheaterEventId, 1);
      assert.equal(result.errors?.[0]?.extensions?.code, 'TicketSaleNotStartedError');

      await setSaleRules({ salesEnd: new Date(Date.now() - day) });
      result = await addTickets(cartId, TheaterEventId, 1);
      assert.equal(result.errors?.[0]?.extensions?.code, 'TicketSaleEndedError');

      await setSaleRules({ maxPerOrder: 2, salesStart: new Date(Date.now() - day) });
      result = await addTickets(cartId, TheaterEventId, 2);
      assert.ifError(result.errors?.[0]);
      result = await addTickets(cartId, TheaterEventId, 1);
      assert.equal(result.errors?.[0]?.extensions?.code, 'TicketOrderLimitExceededError');
      assert.equal(result.errors?.[0]?.extensions?.maxPerOrder, 2);

      result = await userFetch({
        query:
          'mutation ($orderId: ID, $items: [OrderItemInput!]!) { addMultipleCartProducts(orderId: $orderId, items: $items) { _id } }',
        variables: {
          orderId: await createCart('tickets-batch'),
          items: [2, 1].map((quantity) => ({ productId: TheaterEventId, quantity })),
        },
      });
      assert.equal(result.errors?.[0]?.extensions?.code, 'TicketOrderLimitExceededError');
    } finally {
      await db
        .collection('products')
        .updateOne({ _id: TheaterEventId }, { $unset: { 'meta.saleRules': 1 } });
    }
  });

  test('checkout emits TOKEN_CREATED for each issued ticket', async () => {
    const { order, tickets } = await buyTickets(userFetch, {
      orderNumber: 'tickets-created-event',
      positions: [{ productId: TheaterEventId, quantity: 2 }],
    });
    const [item] = order.items;

    const events = await waitForEvents(
      db,
      { type: 'TOKEN_CREATED', 'payload.token.orderPositionId': item._id },
      2,
    );
    assert.deepEqual(
      events.map(({ payload }) => payload.token._id).toSorted(),
      tickets.map(({ _id }) => _id).toSorted(),
    );
    assert.ok(events.every(({ payload }) => payload.token.productId === TheaterEventId));
  });

  test('the order confirmation lists the tickets with their date', async () => {
    const { order } = await buyTickets(userFetch, {
      orderNumber: 'tickets-confirmation',
      positions: [{ productId: TheaterEventId, quantity: 1 }],
    });
    const [email] = await MessagingDirector.getTemplate('ORDER_CONFIRMATION')!(
      { template: 'ORDER_CONFIRMATION', orderId: order._id, locale: 'de' },
      getTestPlatform().unchainedAPI,
    );
    const theater = await db.collection('products').findOne({ _id: TheaterEventId });
    const when = new Date(theater.meta.slot).toLocaleString('de', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    assert.ok(email.input.text.startsWith('\nThank you very much for your order.'), email.input.text);
    assert.ok(
      email.input.text.endsWith(`Your tickets:\n\n1 × Theater, concert\n${when}, Stadttheater\n`),
      email.input.text,
    );
  });

  test('next to an ETH minter the ticket issuer issues once, and its tickets keep asking it', async () => {
    const { data, errors } = await adminFetch({
      query: /* GraphQL */ `
        mutation CreateMinter {
          createWarehousingProvider(
            warehousingProvider: {
              type: VIRTUAL
              adapterKey: "shop.unchained.warehousing.infinite-minter"
            }
          ) {
            _id
          }
        }
      `,
    });
    assert.ifError(errors?.[0]);
    const minterId = data.createWarehousingProvider._id;
    const { filterSupportedProviders } = warehousingSettings;
    const theater = await db.collection('products').findOne({ _id: TheaterEventId });
    const isInvalidateable = async (tokenId: string) => {
      const result = await adminFetch({
        query: /* GraphQL */ `
          query Redeemable($tokenId: ID!) {
            token(tokenId: $tokenId) {
              isInvalidateable
            }
          }
        `,
        variables: { tokenId },
      });
      assert.ifError(result.errors?.[0]);
      return result.data.token.isInvalidateable;
    };

    try {
      const { order, tickets } = await buyTickets(userFetch, {
        orderNumber: 'tickets-one-issuer',
        positions: [{ productId: TheaterEventId, quantity: 2 }],
      });
      const stored = await db
        .collection('token_surrogates')
        .find({ orderPositionId: order.items[0]._id })
        .toArray();
      assert.deepEqual(
        stored.map(({ warehousingProviderId }) => warehousingProviderId),
        [TicketIssuerProvider._id, TicketIssuerProvider._id],
      );

      // Outside the entry window only the ticket issuer refuses, the minter would redeem
      warehousingSettings.filterSupportedProviders = async ({ providers }) =>
        providers.filter(({ _id }) => _id !== TicketIssuerProvider._id);
      await db
        .collection('products')
        .updateOne({ _id: TheaterEventId }, { $set: { 'meta.slot': '2099-01-01T19:30:00.000Z' } });
      assert.equal(await isInvalidateable(tickets[0]._id), false);
      await db
        .collection('token_surrogates')
        .updateOne({ _id: tickets[1]._id }, { $unset: { warehousingProviderId: 1 } });
      assert.equal(await isInvalidateable(tickets[1]._id), true);
    } finally {
      warehousingSettings.filterSupportedProviders = filterSupportedProviders;
      await db
        .collection('products')
        .updateOne({ _id: TheaterEventId }, { $set: { 'meta.slot': theater.meta.slot } });
      await adminFetch({
        query: /* GraphQL */ `
          mutation RemoveMinter($warehousingProviderId: ID!) {
            removeWarehousingProvider(warehousingProviderId: $warehousingProviderId) {
              _id
            }
          }
        `,
        variables: { warehousingProviderId: minterId },
      });
    }
  });

  test('an owner with a supply snapshot limits carts and availability to it', async () => {
    const productId = 'ticket-event-snapshot';
    const theater = await db.collection('products').findOne({ _id: TheaterEventId });
    await db.collection('products').insertOne({
      ...theater,
      _id: productId,
      meta: { ...theater.meta, snapshotSupply: 1 },
    });
    const { data, errors } = await adminFetch({
      query: /* GraphQL */ `
        mutation CreateSnapshotOwner {
          createWarehousingProvider(
            warehousingProvider: {
              type: VIRTUAL
              adapterKey: "shop.unchained.warehousing.virtual.snapshot"
            }
          ) {
            _id
          }
        }
      `,
    });
    assert.ifError(errors?.[0]);
    const snapshotOwnerId = data.createWarehousingProvider._id;
    const { filterSupportedProviders } = warehousingSettings;
    warehousingSettings.filterSupportedProviders = async ({ providers, product }) =>
      (product as { _id: string })?._id === productId
        ? providers.filter(({ _id }) => _id !== TicketIssuerProvider._id)
        : providers;

    try {
      const cartId = await createCart('tickets-snapshot');
      const soldOut = await addTickets(cartId, productId, 2);
      assert.equal(soldOut.errors?.[0]?.extensions?.code, 'ProductSoldOutError');
      assert.equal(soldOut.errors?.[0]?.extensions?.available, 1);
      assert.equal(await availableOf(productId), 1);
    } finally {
      warehousingSettings.filterSupportedProviders = filterSupportedProviders;
      await adminFetch({
        query: /* GraphQL */ `
          mutation RemoveSnapshotOwner($warehousingProviderId: ID!) {
            removeWarehousingProvider(warehousingProviderId: $warehousingProviderId) {
              _id
            }
          }
        `,
        variables: { warehousingProviderId: snapshotOwnerId },
      });
    }
  });

  test.describe('Order.magicKey and Order.ticketsPdfUrl', () => {
    let orderId: string;
    let magicKey: string;

    test.before(async () => {
      const { order } = await buyTickets(userFetch, {
        orderNumber: 'tickets-magic-key',
        positions: [{ productId: TheaterEventId, quantity: 1 }],
      });
      orderId = order._id;
    });

    test('the owner gets the magic key; without a PDF renderer there is no PDF link', async () => {
      const { data, errors } = await userFetch({ query: ORDER_MAGIC_KEY, variables: { orderId } });
      assert.ifError(errors?.[0]);
      assert.match(data.order.magicKey, /^[a-f\d]{64}$/);
      assert.equal(data.order.ticketsPdfUrl, null);
      magicKey = data.order.magicKey;
    });

    test('with a PDF renderer the link carries the magic key as otp', async () => {
      registerRenderer(RendererTypes.ORDER_PDF, async () => Readable.from(['%PDF-1.4 stub']));
      try {
        const { data, errors } = await userFetch({
          query: ORDER_MAGIC_KEY,
          variables: { orderId, variant: 'receipt' },
        });
        assert.ifError(errors?.[0]);
        const url = new URL(data.order.ticketsPdfUrl);
        assert.equal(`${url.origin}${url.pathname}`, `${getServerBaseUrl()}/rest/print_tickets`);
        assert.equal(url.searchParams.get('orderId'), orderId);
        assert.equal(url.searchParams.get('otp'), magicKey);
        assert.equal(url.searchParams.get('variant'), 'receipt');
      } finally {
        registerRenderer(RendererTypes.ORDER_PDF, null);
      }
    });

    test('administrators get the magic key, other users only when they present it', async () => {
      const admin = await adminFetch({ query: ORDER_MAGIC_KEY, variables: { orderId } });
      assert.ifError(admin.errors?.[0]);
      assert.equal(admin.data.order.magicKey, magicKey);

      // Gate staff may not see the order at all
      const gate = await createLoggedInGraphqlFetch(GATE_TOKEN)({
        query: ORDER_MAGIC_KEY,
        variables: { orderId },
      });
      assert.equal(gate.errors?.[0]?.extensions?.code, 'NoPermissionError');

      // Anybody presenting the key opens the order and reads the key back
      const anonymous = createAnonymousGraphqlFetch();
      const withKey = await anonymous({
        query: ORDER_MAGIC_KEY,
        variables: { orderId },
        headers: { 'x-magic-key': magicKey },
      });
      assert.ifError(withKey.errors?.[0]);
      assert.equal(withKey.data.order.magicKey, magicKey);

      const wrongKey = await anonymous({
        query: ORDER_MAGIC_KEY,
        variables: { orderId },
        headers: { 'x-magic-key': 'f'.repeat(64) },
      });
      assert.equal(wrongKey.errors?.[0]?.extensions?.code, 'NoPermissionError');
    });

    test('tickets link their order for the buyer and administrators, not for gate staff', async () => {
      const EVENT_TICKET_ORDERS = /* GraphQL */ `
        query EventTicketOrders($productId: ID!) {
          product(productId: $productId) {
            ... on TokenizedProduct {
              tokens {
                _id
                order {
                  _id
                  orderNumber
                }
              }
            }
          }
        }
      `;
      const admin = await adminFetch({
        query: EVENT_TICKET_ORDERS,
        variables: { productId: TheaterEventId },
      });
      assert.ifError(admin.errors?.[0]);
      const ticketsOfOrder = admin.data.product.tokens.filter(({ order }) => order?._id === orderId);
      assert.equal(ticketsOfOrder.length, 1);
      assert.equal(ticketsOfOrder[0].order.orderNumber, 'tickets-magic-key');

      const buyer = await userFetch({
        query: /* GraphQL */ `
          query BuyerTicketOrders($orderId: ID!) {
            order(orderId: $orderId) {
              items {
                tokens {
                  order {
                    _id
                  }
                }
              }
            }
          }
        `,
        variables: { orderId },
      });
      assert.ifError(buyer.errors?.[0]);
      assert.deepEqual(
        buyer.data.order.items.flatMap(({ tokens }) => tokens.map(({ order }) => order?._id)),
        [orderId],
      );

      // Gate staff see the event's tickets but not the orders behind them
      const gate = await createLoggedInGraphqlFetch(GATE_TOKEN)({
        query: EVENT_TICKET_ORDERS,
        variables: { productId: TheaterEventId },
      });
      assert.ifError(gate.errors?.[0]);
      assert.ok(gate.data.product.tokens.length > 0);
      assert.ok(gate.data.product.tokens.every(({ order }) => order === null));
    });

    test('carts have no magic key', async () => {
      const cartId = await createCart('tickets-cart-without-key');
      const { data, errors } = await userFetch({
        query: ORDER_MAGIC_KEY,
        variables: { orderId: cartId },
      });
      assert.ifError(errors?.[0]);
      assert.equal(data.order.magicKey, null);
      assert.equal(data.order.ticketsPdfUrl, null);
    });
  });
});
