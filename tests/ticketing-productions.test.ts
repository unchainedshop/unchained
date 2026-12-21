import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReadStream, statSync } from 'node:fs';
import { setupDatabase, createLoggedInGraphqlFetch, putFile } from './helpers.js';
import { getTestPlatform } from './setup.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import seedTicketing, {
  ConcertEventId,
  TheaterEventId,
  PRODUCER_B_TOKEN,
  buyTickets,
} from './seeds/ticketing.js';

const DAY = 24 * 60 * 60 * 1000;

const CHF = (amount) => [
  { amount, isTaxable: true, isNetPrice: false, currencyCode: 'CHF', countryCode: 'CH' },
];

const PRODUCTION_FIELDS = /* GraphQL */ `
  fragment ProductionFields on Product {
    _id
    status
    tags
    ... on ConfigurableProduct {
      ticketProduction {
        location
        durationMinutes
        doorsOpenMinutesBefore
        saleRules {
          salesStart {
            at
            minutesBeforeStart
          }
          maxPerOrder
        }
        categories {
          code
          capacity
          pricing {
            amount
            currencyCode
          }
          option {
            value
            texts(forceLocale: "de") {
              title
            }
          }
        }
      }
      assignments(includeInactive: true) {
        vectors {
          variation {
            key
          }
          option {
            value
          }
        }
        product {
          _id
          ... on TokenizedProduct {
            contractConfiguration {
              supply
            }
            event {
              startsAt
              location
              category
              categoryTitle(forceLocale: "de")
              productionId
              overridden
              saleRules {
                salesStart {
                  at
                  minutesBeforeStart
                }
                maxPerOrder
              }
            }
          }
        }
      }
    }
  }
`;

const CREATE_PRODUCTION = /* GraphQL */ `
  mutation CreateProduction($production: CreateTicketProductionInput!) {
    createTicketProduction(production: $production) {
      ...ProductionFields
    }
  }
  ${PRODUCTION_FIELDS}
`;

const vectorOf = (assignment) =>
  Object.fromEntries(assignment.vectors.map(({ variation, option }) => [variation.key, option.value]));

const IMAGE = new URL('./assets/zurich.jpg', import.meta.url);

const uploadProductionImage = async (graphqlFetch, productionId: string, mediaName: string) => {
  const prepared = await graphqlFetch({
    query: /* GraphQL */ `
      mutation Prepare($productionId: ID!, $mediaName: String!) {
        prepareTicketProductionMediaUpload(productionId: $productionId, mediaName: $mediaName) {
          _id
          putURL
        }
      }
    `,
    variables: { productionId, mediaName },
  });
  if (prepared.errors) return prepared;
  const { _id, putURL } = prepared.data.prepareTicketProductionMediaUpload;
  await putFile(createReadStream(IMAGE), { url: putURL, type: 'image/jpeg' });
  return graphqlFetch({
    query: /* GraphQL */ `
      mutation Confirm($mediaUploadTicketId: ID!, $size: Int!, $type: String!) {
        confirmMediaUpload(mediaUploadTicketId: $mediaUploadTicketId, size: $size, type: $type) {
          _id
        }
      }
    `,
    variables: { mediaUploadTicketId: _id, size: statSync(IMAGE).size, type: 'image/jpeg' },
  });
};

test.describe('Ticketing: productions', () => {
  let adminFetch;
  let producerFetch;
  const first = new Date(Date.now() + 10 * DAY);
  first.setUTCHours(18, 0, 0, 0);
  const second = new Date(first.getTime() + DAY);

  test.before(async () => {
    const [db] = await setupDatabase();
    await seedTicketing(db);
    adminFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
    producerFetch = createLoggedInGraphqlFetch(PRODUCER_B_TOKEN);
  });

  let productionId: string;

  test('sold tickets count issued units and require permission to view the event’s tickets', async (t) => {
    const query = {
      query: /* GraphQL */ `
        query Sold($id: ID!, $withSoldTickets: Boolean! = true) {
          product(productId: $id) {
            _id
            ... on TokenizedProduct {
              event {
                isCanceled
                soldTickets @include(if: $withSoldTickets)
              }
            }
          }
        }
      `,
      variables: { id: ConcertEventId },
    };
    const soldTo = async (viewer) => {
      const { data, errors } = await viewer(query);
      assert.ifError(errors?.[0]);
      assert.equal(data.product._id, ConcertEventId);
      return data.product.event.soldTickets;
    };
    assert.equal(await soldTo(adminFetch), 0);
    const tokens = getTestPlatform().db.collection('token_surrogates');
    const { insertedIds } = await tokens.insertMany([
      { _id: 'sold-pair', productId: ConcertEventId, quantity: 2 },
      { _id: 'sold-redeemed', productId: ConcertEventId, quantity: 1, invalidatedDate: new Date() },
      { _id: 'sold-cancelled', productId: ConcertEventId, quantity: 4, meta: { cancelled: true } },
    ]);
    t.after(() => tokens.deleteMany({ _id: { $in: Object.values(insertedIds) } }));
    assert.equal(await soldTo(adminFetch), 3);
    const denied = await producerFetch(query);
    assert.equal(denied.errors?.[0]?.extensions?.code, 'NoPermissionError');
    assert.equal(denied.errors[0].extensions.action, 'viewTokens');
    assert.deepEqual(denied.errors[0].path, ['product', 'event', 'soldTickets']);

    const skipped = await producerFetch({
      ...query,
      variables: { ...query.variables, withSoldTickets: false },
    });
    assert.ifError(skipped.errors?.[0]);
    assert.deepEqual(skipped.data.product.event, { isCanceled: false });
  });

  test('scoped production staff can request counts for their own performances', async (t) => {
    const products = getTestPlatform().db.collection('products');
    const { insertedId } = await products.insertOne({
      _id: 'production-scoped-sales',
      type: 'CONFIGURABLE_PRODUCT',
      status: 'ACTIVE',
      tags: ['ticket-production'],
      proxy: {
        assignments: [ConcertEventId, TheaterEventId].map((productId) => ({ productId, vector: {} })),
      },
    });
    t.after(() => products.deleteOne({ _id: insertedId }));
    const { data, errors } = await producerFetch({
      query: `query Sold($id: ID!) {
        ticketEvents(productionId: $id, limit: 0) {
          _id
          ... on TokenizedProduct { event { soldTickets } }
        }
      }`,
      variables: { id: insertedId },
    });
    assert.ifError(errors?.[0]);
    assert.deepEqual(data.ticketEvents, [{ _id: TheaterEventId, event: { soldTickets: 0 } }]);
  });

  test('sale rules expose fixed and relative times and return null for an invalid stored date', async (t) => {
    const products = getTestPlatform().db.collection('products');
    const event = { _id: ConcertEventId };
    t.after(() => products.updateOne(event, { $unset: { 'meta.saleRules': 1 } }));
    const readRules = async (saleRules) => {
      await products.updateOne(event, { $set: { 'meta.saleRules': saleRules } });
      const { data, errors } = await adminFetch({
        query: `query SaleRules($id: ID!) {
          product(productId: $id) {
            ... on TokenizedProduct {
              event {
                ownSaleRules {
                  onSale
                  maxPerOrder
                  salesStart { at minutesBeforeStart }
                  salesEnd { at minutesBeforeStart }
                }
              }
            }
          }
        }`,
        variables: { id: ConcertEventId },
      });
      assert.ifError(errors?.[0]);
      return data.product.event.ownSaleRules;
    };
    const at = first.toISOString();
    assert.deepEqual(
      await readRules({ onSale: false, salesStart: at, salesEnd: { minutesBeforeStart: 0 } }),
      {
        onSale: false,
        maxPerOrder: null,
        salesStart: { at, minutesBeforeStart: null },
        salesEnd: { at: null, minutesBeforeStart: 0 },
      },
    );
    assert.deepEqual(await readRules({ maxPerOrder: 0, salesStart: 'invalid date' }), {
      onSale: null,
      maxPerOrder: 0,
      salesStart: null,
      salesEnd: null,
    });
  });

  test('a production with two performances in two categories is created in one mutation', async () => {
    const { data, errors } = await adminFetch({
      query: CREATE_PRODUCTION,
      variables: {
        production: {
          texts: [{ locale: 'de', title: 'Hamlet', slug: 'hamlet' }],
          tags: ['organizer-a'],
          location: 'Grosse Bühne',
          durationMinutes: 150,
          saleRules: { maxPerOrder: 6 },
          categories: [
            {
              code: 'adult',
              texts: [{ locale: 'de', title: 'Erwachsene' }],
              capacity: 100,
              pricing: CHF(4500),
            },
            {
              code: 'reduced',
              texts: [{ locale: 'de', title: 'Ermässigt' }],
              capacity: 20,
              pricing: CHF(2500),
            },
          ],
          performances: [
            { startsAt: first.toISOString() },
            { startsAt: second.toISOString(), tickets: [{ category: 'adult', supply: 50 }] },
          ],
        },
      },
    });
    assert.ifError(errors?.[0]);
    const production = data.createTicketProduction;
    productionId = production._id;
    assert.equal(production.status, 'DRAFT');
    assert.ok(
      production.assignments.every(({ product }) => product.event.productionId === productionId),
      'every date knows its production',
    );
    assert.deepEqual(production.tags, ['ticket-production', 'organizer-a']);
    assert.deepEqual(production.ticketProduction, {
      location: 'Grosse Bühne',
      durationMinutes: 150,
      doorsOpenMinutesBefore: null,
      saleRules: { salesStart: null, maxPerOrder: 6 },
      categories: [
        {
          code: 'adult',
          capacity: 100,
          pricing: [{ amount: 4500, currencyCode: 'CHF' }],
          option: { value: 'adult', texts: { title: 'Erwachsene' } },
        },
        {
          code: 'reduced',
          capacity: 20,
          pricing: [{ amount: 2500, currencyCode: 'CHF' }],
          option: { value: 'reduced', texts: { title: 'Ermässigt' } },
        },
      ],
    });
    assert.deepEqual(production.assignments.map(vectorOf), [
      { slot: first.toISOString(), category: 'adult' },
      { slot: first.toISOString(), category: 'reduced' },
      { slot: second.toISOString(), category: 'adult' },
      { slot: second.toISOString(), category: 'reduced' },
    ]);
    const [adultFirst, , adultSecond] = production.assignments.map(({ product }) => product);
    assert.equal(new Date(adultFirst.event.startsAt).getTime(), first.getTime());
    assert.equal(adultFirst.event.location, 'Grosse Bühne');
    assert.equal(adultFirst.event.category, 'adult');
    // The name of the category is the text of the production's category option
    assert.equal(adultFirst.event.categoryTitle, 'Erwachsene');
    // The sale rules of the production apply to its performances
    assert.deepEqual(adultFirst.event.saleRules, { salesStart: null, maxPerOrder: 6 });
    assert.equal(adultFirst.contractConfiguration.supply, 100);
    assert.equal(adultSecond.contractConfiguration.supply, 50);
  });

  test('productions, their performances and standalone events are listed separately', async () => {
    const { data, errors } = await adminFetch({
      query: /* GraphQL */ `
        query Lists($productionId: ID!) {
          ticketProductions {
            _id
          }
          ticketProductionsCount
          performances: ticketEvents(productionId: $productionId) {
            _id
          }
          performancesCount: ticketEventsCount(productionId: $productionId)
          standalone: ticketEvents(standalone: true) {
            _id
          }
        }
      `,
      variables: { productionId },
    });
    assert.ifError(errors?.[0]);
    assert.deepEqual(
      data.ticketProductions.map(({ _id }) => _id),
      [productionId],
    );
    assert.equal(data.ticketProductionsCount, 1);
    assert.equal(data.performances.length, 4);
    assert.equal(data.performancesCount, 4);
    const standaloneIds = data.standalone.map(({ _id }) => _id);
    assert.ok(standaloneIds.includes(ConcertEventId));
    assert.ok(!standaloneIds.some((id) => data.performances.some(({ _id }) => _id === id)));
  });

  test('performances are added, changed and removed', async () => {
    const third = new Date(second.getTime() + DAY);
    const added = await adminFetch({
      query: /* GraphQL */ `
        mutation Add($productionId: ID!, $performance: TicketPerformanceInput!) {
          addTicketPerformance(productionId: $productionId, performance: $performance) {
            ...ProductionFields
          }
        }
        ${PRODUCTION_FIELDS}
      `,
      variables: { productionId, performance: { startsAt: third.toISOString(), location: 'Studio' } },
    });
    assert.ifError(added.errors?.[0]);
    assert.equal(added.data.addTicketPerformance.assignments.length, 6);

    const updated = await adminFetch({
      query: /* GraphQL */ `
        mutation Update(
          $productionId: ID!
          $startsAt: DateTimeISO!
          $performance: UpdateTicketPerformanceInput!
        ) {
          updateTicketPerformance(
            productionId: $productionId
            startsAt: $startsAt
            performance: $performance
          ) {
            ...ProductionFields
          }
        }
        ${PRODUCTION_FIELDS}
      `,
      variables: {
        productionId,
        startsAt: third.toISOString(),
        performance: { saleRules: { maxPerOrder: 2 }, tickets: [{ category: 'reduced', supply: 5 }] },
      },
    });
    assert.ifError(updated.errors?.[0]);
    const thirdPerformance = updated.data.updateTicketPerformance.assignments.filter(
      (assignment) => vectorOf(assignment).slot === third.toISOString(),
    );
    assert.deepEqual(thirdPerformance[0].product.event.overridden, ['location']);
    assert.deepEqual(thirdPerformance[0].product.event.saleRules, { salesStart: null, maxPerOrder: 2 });
    assert.equal(thirdPerformance[1].product.contractConfiguration.supply, 5);

    const removed = await adminFetch({
      query: /* GraphQL */ `
        mutation Remove($productionId: ID!, $startsAt: DateTimeISO!) {
          removeTicketPerformance(productionId: $productionId, startsAt: $startsAt) {
            ...ProductionFields
          }
        }
        ${PRODUCTION_FIELDS}
      `,
      variables: { productionId, startsAt: third.toISOString() },
    });
    assert.ifError(removed.errors?.[0]);
    assert.equal(removed.data.removeTicketPerformance.assignments.length, 4);
    const product = await adminFetch({
      query: `query P($productId: ID!) { product(productId: $productId) { _id status } }`,
      variables: { productId: thirdPerformance[0].product._id },
    });
    assert.equal(product.data.product?.status ?? 'DELETED', 'DELETED');
  });

  test('capacity changes and removals count the seats that carts reserve', async () => {
    const productionOf = async () =>
      (
        await adminFetch({
          query: /* GraphQL */ `
            query Production($productId: ID!) {
              product(productId: $productId) {
                ...ProductionFields
              }
            }
            ${PRODUCTION_FIELDS}
          `,
          variables: { productId: productionId },
        })
      ).data.product;
    const startsAt = second.toISOString();
    const before = await productionOf();
    const [ticket] = before.assignments.filter((assignment) => vectorOf(assignment).slot === startsAt);

    const { warehousing } = getTestPlatform().unchainedAPI.modules;
    await warehousing.reserveTokens({ productId: ticket.product._id, orderId: 'cart', quantity: 4 });
    try {
      const updated = await adminFetch({
        query: /* GraphQL */ `
          mutation Update(
            $productionId: ID!
            $startsAt: DateTimeISO!
            $performance: UpdateTicketPerformanceInput!
          ) {
            updateTicketPerformance(
              productionId: $productionId
              startsAt: $startsAt
              performance: $performance
            ) {
              _id
            }
          }
        `,
        variables: {
          productionId,
          startsAt,
          performance: { tickets: [{ category: vectorOf(ticket).category, supply: 3 }] },
        },
      });
      assert.equal(updated.errors?.[0]?.extensions?.code, 'TicketSupplyBelowSoldError');
      const removed = await adminFetch({
        query: /* GraphQL */ `
          mutation Remove($productionId: ID!, $startsAt: DateTimeISO!) {
            removeTicketPerformance(productionId: $productionId, startsAt: $startsAt) {
              _id
            }
          }
        `,
        variables: { productionId, startsAt },
      });
      assert.equal(removed.errors?.[0]?.extensions?.code, 'TicketPerformanceHasTicketsError');
    } finally {
      await warehousing.releaseTokenReservations('cart');
    }
    assert.deepEqual((await productionOf()).assignments, before.assignments, 'nothing changed');
  });

  test('the start and category of a performance only change through its production', async () => {
    const { data } = await adminFetch({
      query: `query E($productionId: ID!) { ticketEvents(productionId: $productionId) { _id } }`,
      variables: { productionId },
    });
    const [performance] = data.ticketEvents;
    const moved = await adminFetch({
      query: /* GraphQL */ `
        mutation Move($productId: ID!, $startsAt: DateTimeISO) {
          updateTicketEvent(productId: $productId, event: { startsAt: $startsAt }) {
            _id
          }
        }
      `,
      variables: { productId: performance._id, startsAt: new Date().toISOString() },
    });
    assert.equal(moved.errors?.[0]?.extensions?.code, 'TicketPerformanceManagedError');

    const located = await adminFetch({
      query: /* GraphQL */ `
        mutation Locate($productId: ID!) {
          updateTicketEvent(productId: $productId, event: { location: "Foyer" }) {
            _id
            ... on TokenizedProduct {
              event {
                location
                overridden
              }
            }
          }
        }
      `,
      variables: { productId: performance._id },
    });
    assert.ifError(located.errors?.[0]);
    assert.deepEqual(located.data.updateTicketEvent.event, {
      location: 'Foyer',
      overridden: ['location'],
    });
  });

  test('producers stay within their organizer scope', async () => {
    const outside = await producerFetch({
      query: CREATE_PRODUCTION,
      variables: { production: { texts: [{ locale: 'de', title: 'Faust' }], tags: ['organizer-a'] } },
    });
    assert.match(outside.errors?.[0]?.message ?? '', /permission/i);

    const own = await producerFetch({
      query: CREATE_PRODUCTION,
      variables: {
        production: {
          texts: [{ locale: 'de', title: 'Faust' }],
          tags: ['organizer-b'],
          performances: [
            {
              startsAt: first.toISOString(),
              tickets: [{ supply: 10, pricing: CHF(3000) }],
            },
          ],
        },
      },
    });
    assert.ifError(own.errors?.[0]);
    assert.deepEqual(own.data.createTicketProduction.assignments.map(vectorOf), [
      { slot: first.toISOString() },
    ]);

    const foreign = await producerFetch({
      query: /* GraphQL */ `
        mutation Add($productionId: ID!) {
          addTicketPerformance(
            productionId: $productionId
            performance: { startsAt: "2030-01-01T18:00:00Z" }
          ) {
            _id
          }
        }
      `,
      variables: { productionId },
    });
    assert.match(foreign.errors?.[0]?.message ?? '', /permission/i);
    const foreignUpload = await uploadProductionImage(producerFetch, productionId, 'poster.jpg');
    assert.match(foreignUpload.errors?.[0]?.message ?? '', /permission/i);
    const ownUpload = await uploadProductionImage(
      producerFetch,
      own.data.createTicketProduction._id,
      'poster.jpg',
    );
    assert.ifError(ownUpload.errors?.[0]);

    const listed = await producerFetch({
      query: '{ ticketProductions { _id } ticketProductionsCount }',
    });
    assert.ifError(listed.errors?.[0]);
    assert.deepEqual(
      listed.data.ticketProductions.map(({ _id }) => _id),
      [own.data.createTicketProduction._id],
    );
    assert.equal(listed.data.ticketProductionsCount, 1);

    const retag = (tags) =>
      producerFetch({
        query: /* GraphQL */ `
          mutation Retag($productionId: ID!, $production: UpdateTicketProductionInput!) {
            updateTicketProduction(productionId: $productionId, production: $production) {
              tags
            }
          }
        `,
        variables: { productionId: own.data.createTicketProduction._id, production: { tags } },
      });
    for (const tags of [['organizer-a'], []]) {
      assert.match((await retag(tags)).errors?.[0]?.message ?? '', /permission/i);
    }
    const retagged = await retag(['organizer-b', 'premiere']);
    assert.ifError(retagged.errors?.[0]);
    assert.deepEqual(retagged.data.updateTicketProduction.tags, [
      'ticket-production',
      'organizer-b',
      'premiere',
    ]);

    const corePublish = await producerFetch({
      query: 'mutation P($productId: ID!) { publishProduct(productId: $productId) { _id } }',
      variables: { productId: productionId },
    });
    assert.equal(corePublish.errors?.[0]?.extensions?.code, 'NoPermissionError');
  });

  test('a catalog assignment cannot displace the production of a performance', async (t) => {
    const products = getTestPlatform().db.collection('products');
    const proxy = { assignments: [{ productId: ConcertEventId, vector: {} }] };
    const productionId = 'second-parent-production';
    const { insertedIds } = await products.insertMany([
      {
        _id: 'first-parent-catalog',
        type: 'CONFIGURABLE_PRODUCT',
        status: 'ACTIVE',
        sequence: 1,
        proxy,
      },
      {
        _id: productionId,
        type: 'CONFIGURABLE_PRODUCT',
        status: null,
        tags: ['ticket-production', 'organizer-a'],
        sequence: 2,
        meta: { saleRules: { onSale: false } },
        proxy,
      },
    ]);
    t.after(() => products.deleteMany({ _id: { $in: Object.values(insertedIds) } }));
    const eventOf = async (viewer) => {
      const { data, errors } = await viewer({
        query: `query Event($id: ID!) {
          product(productId: $id) {
            ... on TokenizedProduct { event { productionId saleRules { onSale } } }
          }
        }`,
        variables: { id: ConcertEventId },
      });
      assert.ifError(errors?.[0]);
      return data.product.event;
    };
    const buyerFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    const expected = { productionId, saleRules: { onSale: false } };
    for (const viewer of [buyerFetch, producerFetch, adminFetch]) {
      assert.deepEqual(await eventOf(viewer), expected);
    }

    const move = await adminFetch({
      query:
        'mutation Move($id: ID!, $start: DateTimeISO!) { updateTicketEvent(productId: $id, event: { startsAt: $start }) { _id } }',
      variables: { id: ConcertEventId, start: first.toISOString() },
    });
    assert.equal(move.errors?.[0]?.extensions?.code, 'TicketPerformanceManagedError');
    const add = await buyerFetch({
      query: 'mutation Add($id: ID!) { addCartProduct(productId: $id, quantity: 1) { _id } }',
      variables: { id: ConcertEventId },
    });
    assert.equal(add.errors?.[0]?.extensions?.code, 'TicketNotOnSaleError');
    await products.updateOne({ _id: productionId }, { $set: { status: 'ACTIVE' } });
    assert.deepEqual(await eventOf(buyerFetch), expected);
    await products.updateOne({ _id: productionId }, { $set: { status: 'DELETED' } });
    assert.deepEqual(await eventOf(buyerFetch), { productionId: null, saleRules: { onSale: null } });
  });

  test('checkout applies the sale rules of the production', async () => {
    const { data } = await adminFetch({
      query: `query E($productionId: ID!) { ticketEvents(productionId: $productionId) { _id } }`,
      variables: { productionId },
    });
    await adminFetch({
      query: `mutation P($productionId: ID!) { publishTicketProduction(productionId: $productionId) { _id } }`,
      variables: { productionId },
    });
    const tooMany = await adminFetch({
      query: /* GraphQL */ `
        mutation Add($productId: ID!) {
          addCartProduct(productId: $productId, quantity: 7) {
            _id
          }
        }
      `,
      variables: { productId: data.ticketEvents[0]._id },
    });
    assert.equal(tooMany.errors?.[0]?.extensions?.code, 'TicketOrderLimitExceededError');
  });
});

test.describe('Ticketing: production changes', () => {
  let adminFetch;
  const start = new Date(Date.now() + 20 * DAY);
  start.setUTCHours(19, 30, 0, 0);

  const run = async (query: string, variables: Record<string, unknown>) => {
    const fragment = query.includes('...ProductionFields') ? PRODUCTION_FIELDS : '';
    const { data, errors } = await adminFetch({ query: `${query}\n${fragment}`, variables });
    assert.ifError(errors?.[0]);
    return Object.values(data)[0] as any;
  };

  test.before(async () => {
    adminFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test('changes, categories, cancellation and removal of a production', async () => {
    const created = await run(
      /* GraphQL */ `
        mutation Create($production: CreateTicketProductionInput!) {
          createTicketProduction(production: $production) {
            ...ProductionFields
          }
        }
      `,
      {
        production: {
          texts: [{ locale: 'de', title: 'Faust', slug: 'faust' }],
          location: 'Saal',
          categories: [
            {
              code: 'adult',
              capacity: 10,
              pricing: CHF(3000),
            },
          ],
          performances: [{ startsAt: start.toISOString() }],
        },
      },
    );
    const productionId = created._id;

    const changed = await run(
      /* GraphQL */ `
        mutation Change($productionId: ID!, $production: UpdateTicketProductionInput!) {
          updateTicketProduction(productionId: $productionId, production: $production) {
            ...ProductionFields
          }
        }
      `,
      {
        productionId,
        production: {
          texts: [{ locale: 'de', title: 'Faust I' }],
          location: 'Grosser Saal',
          saleRules: { onSale: true },
        },
      },
    );
    assert.equal(changed.ticketProduction.location, 'Grosser Saal');
    assert.equal(changed.assignments[0].product.event.location, 'Grosser Saal');

    const withBox = await run(
      /* GraphQL */ `
        mutation AddCategory($productionId: ID!, $category: TicketCategoryInput!) {
          addTicketCategory(productionId: $productionId, category: $category) {
            ...ProductionFields
          }
        }
      `,
      {
        productionId,
        category: {
          code: 'box',
          texts: [{ locale: 'de', title: 'Loge' }],
          capacity: 4,
          pricing: CHF(9000),
        },
      },
    );
    assert.deepEqual(
      withBox.ticketProduction.categories.map(({ code }) => code),
      ['adult', 'box'],
    );
    assert.equal(withBox.assignments.length, 2);

    const resized = await run(
      /* GraphQL */ `
        mutation Resize($productionId: ID!, $code: String!, $category: UpdateTicketCategoryInput!) {
          updateTicketCategory(
            productionId: $productionId
            code: $code
            category: $category
            applyToPerformances: true
          ) {
            ...ProductionFields
          }
        }
      `,
      { productionId, code: 'box', category: { capacity: 6 } },
    );
    const box = resized.assignments.find((assignment) => vectorOf(assignment).category === 'box');
    assert.equal(box.product.contractConfiguration.supply, 6);

    const withoutBox = await run(
      /* GraphQL */ `
        mutation RemoveCategory($productionId: ID!, $code: String!) {
          removeTicketCategory(productionId: $productionId, code: $code) {
            ...ProductionFields
          }
        }
      `,
      { productionId, code: 'box' },
    );
    assert.equal(withoutBox.assignments.length, 1);

    const synced = await run(
      /* GraphQL */ `
        mutation Sync($productionId: ID!) {
          syncTicketProduction(productionId: $productionId) {
            ...ProductionFields
          }
        }
      `,
      { productionId },
    );
    assert.equal(synced._id, productionId);

    await run(
      /* GraphQL */ `
        mutation Publish($productionId: ID!) {
          publishTicketProduction(productionId: $productionId) {
            ...ProductionFields
          }
        }
      `,
      { productionId },
    );
    const { data: cancelled, errors: cancelErrors } = await adminFetch({
      query: /* GraphQL */ `
        mutation Cancel($productionId: ID!, $startsAt: DateTimeISO!) {
          cancelTicketPerformance(productionId: $productionId, startsAt: $startsAt)
        }
      `,
      variables: { productionId, startsAt: start.toISOString() },
    });
    assert.ifError(cancelErrors?.[0]);
    assert.equal(cancelled.cancelTicketPerformance, 0);
    const afterCancel = await run(
      /* GraphQL */ `
        query Production($productId: ID!) {
          product(productId: $productId) {
            ...ProductionFields
          }
        }
      `,
      { productId: productionId },
    );
    const { data: event } = await adminFetch({
      query: `query E($productId: ID!) { product(productId: $productId) { ... on TokenizedProduct { event { isCanceled } } } }`,
      variables: { productId: afterCancel.assignments[0].product._id },
    });
    assert.equal(event.product.event.isCanceled, true);

    const { data: removed, errors: removeErrors } = await adminFetch({
      query: /* GraphQL */ `
        mutation Remove($productionId: ID!) {
          removeTicketProduction(productionId: $productionId) {
            _id
            status
          }
        }
      `,
      variables: { productionId },
    });
    assert.ifError(removeErrors?.[0]);
    assert.equal(removed.removeTicketProduction.status, 'DELETED');
    const { data: performance } = await adminFetch({
      query: `query P($productId: ID!) { product(productId: $productId) { _id status } }`,
      variables: { productId: afterCancel.assignments[0].product._id },
    });
    assert.equal(performance.product?.status ?? 'DELETED', 'DELETED');
  });

  test('a date with valid tickets keeps its production published until it is cancelled', async () => {
    const created = await run(
      /* GraphQL */ `
        mutation Create($production: CreateTicketProductionInput!) {
          createTicketProduction(production: $production) {
            _id
          }
        }
      `,
      {
        production: {
          texts: [{ locale: 'de', title: 'Familienkonzert', slug: 'familienkonzert' }],
          categories: [
            { code: 'adult', capacity: 10, pricing: CHF(3000) },
            { code: 'child', capacity: 10, pricing: CHF(1500) },
          ],
          performances: [{ startsAt: start.toISOString() }],
        },
      },
    );
    const productionId = created._id;
    await run(
      `mutation Publish($productionId: ID!) { publishTicketProduction(productionId: $productionId) { _id } }`,
      { productionId },
    );
    const { db } = getTestPlatform();
    const { proxy } = await db.collection('products').findOne({ _id: productionId });
    const categoryProduct = (code: string) =>
      proxy.assignments.find(({ vector }) => vector.category === code).productId;
    const { order } = await buyTickets(createLoggedInGraphqlFetch(USER_TOKEN), {
      orderNumber: 'family-concert',
      positions: [
        { productId: categoryProduct('adult'), quantity: 1 },
        { productId: categoryProduct('child'), quantity: 2 },
      ],
    });
    const UNPUBLISH = `mutation U($productionId: ID!) { unpublishTicketProduction(productionId: $productionId) { _id status } }`;
    const refused = await adminFetch({ query: UNPUBLISH, variables: { productionId } });
    assert.equal(refused.errors?.[0]?.extensions?.code, 'InvalidTicketProductionError');
    assert.match(refused.errors[0].message, /valid tickets/);

    const cancelled = await run(
      `mutation Cancel($productionId: ID!, $startsAt: DateTimeISO!) { cancelTicketPerformance(productionId: $productionId, startsAt: $startsAt) }`,
      { productionId, startsAt: start.toISOString() },
    );
    assert.equal(cancelled, 3);
    const messages = await db
      .collection('work_queue')
      .find({
        type: 'MESSAGE',
        'input.template': 'EVENT_CANCELLED',
        'input.orderId': order._id,
        retryOf: null,
      })
      .toArray();
    assert.equal(messages.length, 1);
    assert.equal((await run(UNPUBLISH, { productionId })).status, 'DRAFT');
  });

  test('texts and images of a production reach its dates through the ticketing mutations', async () => {
    const production = await run(
      /* GraphQL */ `
        mutation Create($production: CreateTicketProductionInput!) {
          createTicketProduction(production: $production) {
            ...ProductionFields
          }
        }
      `,
      {
        production: {
          texts: [{ locale: 'de', title: 'Nathan', slug: 'nathan' }],
          categories: [{ code: 'adult', capacity: 10, pricing: CHF(3000) }],
          performances: [
            { startsAt: start.toISOString() },
            { startsAt: new Date(start.getTime() + DAY).toISOString() },
          ],
        },
      },
    );
    const productionId = production._id;
    const productIds = [productionId, ...production.assignments.map(({ product }) => product._id)];

    await run(
      /* GraphQL */ `
        mutation Texts($productionId: ID!, $production: UpdateTicketProductionInput!) {
          updateTicketProduction(productionId: $productionId, production: $production) {
            _id
          }
        }
      `,
      {
        productionId,
        production: {
          texts: [
            {
              locale: 'de',
              slug: 'nathan',
              title: 'Nathan der Weise',
              subtitle: '',
              vendor: '',
              description: 'Ringparabel',
              brand: '',
              labels: [],
            },
          ],
        },
      },
    );
    const texts = await Promise.all(
      productIds.map(
        async (productId) =>
          (
            await run(
              `query Texts($productId: ID!) { product(productId: $productId) { texts(forceLocale: "de") { title description } } }`,
              { productId },
            )
          ).texts,
      ),
    );
    assert.deepEqual(
      texts,
      productIds.map(() => ({ title: 'Nathan der Weise', description: 'Ringparabel' })),
    );

    const mediaOf = async (productId: string) =>
      (
        await run(
          `query Media($productId: ID!) { product(productId: $productId) { media { _id file { _id } } } }`,
          { productId },
        )
      ).media;
    const filesOf = () =>
      Promise.all(
        productIds.map(async (productId) => (await mediaOf(productId)).map(({ file }) => file._id)),
      );
    const upload = async (mediaName: string) => {
      const { data, errors } = await uploadProductionImage(adminFetch, productionId, mediaName);
      assert.ifError(errors?.[0]);
      return data.confirmMediaUpload._id;
    };

    const poster = await upload('poster.jpg');
    const photo = await upload('photo.jpg');
    assert.deepEqual(await filesOf(), [
      [poster, photo],
      [poster, photo],
      [poster, photo],
    ]);

    const [posterMedia, photoMedia] = await mediaOf(productionId);
    await run(
      /* GraphQL */ `
        mutation Reorder($productionId: ID!, $sortKeys: [ReorderProductMediaInput!]!) {
          reorderTicketProductionMedia(productionId: $productionId, sortKeys: $sortKeys) {
            _id
          }
        }
      `,
      {
        productionId,
        sortKeys: [
          { productMediaId: photoMedia._id, sortKey: 0 },
          { productMediaId: posterMedia._id, sortKey: 1 },
        ],
      },
    );
    assert.deepEqual(await filesOf(), [
      [photo, poster],
      [photo, poster],
      [photo, poster],
    ]);

    const remove = (productMediaId: string) =>
      adminFetch({
        query: /* GraphQL */ `
          mutation Remove($productionId: ID!, $productMediaId: ID!) {
            removeTicketProductionMedia(productionId: $productionId, productMediaId: $productMediaId) {
              _id
            }
          }
        `,
        variables: { productionId, productMediaId },
      });
    const [dateMedia] = await mediaOf(productIds[1]);
    const refused = await remove(dateMedia._id);
    assert.equal(refused.errors?.[0]?.extensions?.code, 'TicketProductionMediaNotFoundError');

    const removed = await remove(posterMedia._id);
    assert.ifError(removed.errors?.[0]);
    assert.deepEqual(await filesOf(), [[photo], [photo], [photo]]);
  });
});
