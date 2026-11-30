import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TicketEvent } from './ticket-event.ts';
import { TokenizedProduct } from './tokenized-product.ts';

const EVENT_FIELDS = [
  'startsAt',
  'endsAt',
  'doorsOpenAt',
  'location',
  'durationMinutes',
  'doorsOpenMinutesBefore',
  'category',
  'isCanceled',
  'cancelledDate',
] as const;

// Resolves the plain fields of TokenizedProduct.event like the GraphQL executor does
const resolveEvent = (product: any) => {
  const event = TokenizedProduct.event(product);
  return Object.fromEntries(EVENT_FIELDS.map((field) => [field, TicketEvent[field](event)]));
};

test('ticket events expose every value from the product meta as TokenizedProduct.event', () => {
  const product = {
    _id: 'event',
    meta: {
      slot: '2026-10-01T19:00:00.000Z',
      location: 'Theater',
      durationMinutes: 90,
      doorsOpenMinutesBefore: 30,
      category: 'Parkett',
      cancelled: true,
      cancelledDate: '2026-09-30T08:00:00.000Z',
    },
  } as any;
  assert.deepEqual(resolveEvent(product), {
    startsAt: new Date('2026-10-01T19:00:00Z'),
    endsAt: new Date('2026-10-01T20:30:00Z'),
    doorsOpenAt: new Date('2026-10-01T18:30:00Z'),
    location: 'Theater',
    durationMinutes: 90,
    doorsOpenMinutesBefore: 30,
    category: 'Parkett',
    isCanceled: true,
    cancelledDate: new Date('2026-09-30T08:00:00Z'),
  });

  // Unset or unparsable values are null; the cancellation date only counts for a cancelled event.
  const unscheduled = { _id: 'nft', meta: { slot: 'soon', cancelledDate: new Date() } } as any;
  assert.deepEqual(resolveEvent(unscheduled), {
    startsAt: null,
    endsAt: null,
    doorsOpenAt: null,
    location: null,
    durationMinutes: null,
    doorsOpenMinutesBefore: null,
    category: null,
    isCanceled: false,
    cancelledDate: null,
  });
  assert.equal(resolveEvent({ _id: 'bare' }).isCanceled, false);
});

test('ticket events expose their own and their effective sale rules and the overridden details', async () => {
  const production = {
    _id: 'show',
    type: 'CONFIGURABLE_PRODUCT',
    status: 'ACTIVE',
    tags: ['ticket-production'],
    meta: { saleRules: { onSale: true, salesStart: '2026-10-01T08:00:00.000Z', maxPerOrder: 6 } },
    proxy: { assignments: [{ productId: 'performance', vector: {} }] },
  };
  const context = {
    loaders: {
      productProxiesLoader: {
        load: async ({ productId }: { productId: string }) => {
          assert.equal(productId, 'performance');
          return [
            { ...production, _id: 'catalog', tags: [] },
            { ...production, _id: 'bundle', proxy: {}, bundleItems: [{ productId: 'performance' }] },
            production,
          ];
        },
      },
    },
  } as any;
  const performance = {
    _id: 'performance',
    meta: { saleRules: { maxPerOrder: 2, salesEnd: 'not a date' }, overridden: ['location'] },
  } as any;
  const event = TokenizedProduct.event(performance);
  assert.deepEqual(TicketEvent.ownSaleRules(event), performance.meta.saleRules);
  assert.deepEqual(await TicketEvent.saleRules(event, {} as never, context), {
    ...production.meta.saleRules,
    ...performance.meta.saleRules,
  });
  assert.equal(await TicketEvent.productionId(event, {} as never, context), 'show');
  assert.deepEqual(TicketEvent.overridden(event), ['location']);
  assert.deepEqual(TicketEvent.overridden(TokenizedProduct.event({ _id: 'bare' } as any)), []);
});

test('the category title of an event comes from the batching loaders, not single reads', async () => {
  const locale = new Intl.Locale('de');
  const context = {
    locale: new Intl.Locale('en'),
    loaders: {
      productProxiesLoader: {
        load: async () => [
          {
            _id: 'show',
            type: 'CONFIGURABLE_PRODUCT',
            tags: ['ticket-production'],
            status: 'ACTIVE',
            proxy: { assignments: [{ productId: 'performance' }] },
          },
        ],
      },
      productVariationByKeyLoader: {
        load: async (query: { productId: string; key: string }) => {
          assert.deepEqual(query, { productId: 'show', key: 'category' });
          return { _id: 'show-category' };
        },
      },
      productVariationTextLoader: {
        load: async (query: Record<string, unknown>) => {
          assert.deepEqual(query, {
            productVariationId: 'show-category',
            productVariationOptionValue: 'adult',
            locale,
          });
          return { title: 'Erwachsene' };
        },
      },
    },
    modules: new Proxy({}, { get: () => assert.fail('no single module reads') }),
  } as any;
  const event = TokenizedProduct.event({ _id: 'performance', meta: { category: 'adult' } } as any);
  assert.equal(await TicketEvent.categoryTitle(event, { forceLocale: 'de' }, context), 'Erwachsene');
});
