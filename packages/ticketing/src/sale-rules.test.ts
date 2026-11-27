import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultTicketSaleRules,
  mergeTicketSaleRules,
  normalizeTicketSaleRulesInput,
  readTicketSaleRules,
  resolveTicketSaleTime,
} from './sale-rules.ts';
import { TICKET_PRODUCTION_TAG } from './production.ts';

const start = new Date('2026-10-01T08:00:00.000Z');

test('a sale time is a date or minutes before the start, stored dates stay dates', () => {
  assert.deepEqual(
    normalizeTicketSaleRulesInput({
      salesStart: { at: '2026-10-01T08:00:00.000Z' },
      salesEnd: { minutesBeforeStart: -30 },
    }),
    { salesStart: start, salesEnd: { minutesBeforeStart: -30 } },
  );
  assert.deepEqual(normalizeTicketSaleRulesInput({ salesStart: start, salesEnd: start.toISOString() }), {
    salesStart: start,
    salesEnd: start,
  });
  for (const salesEnd of [
    {},
    { at: start, minutesBeforeStart: 0 },
    { minutesBeforeStart: 1.5 },
    { minutesBeforeStart: 2_147_483_648 },
  ]) {
    assert.equal(normalizeTicketSaleRulesInput({ salesEnd }), null);
  }
  const event = { _id: 'e', meta: { slot: '2026-10-25T03:30:00+01:00' } } as any;
  // Elapsed minutes, so the switch back from summer time on the 25th does not move the end
  assert.deepEqual(
    resolveTicketSaleTime({ minutesBeforeStart: 60 }, event),
    new Date('2026-10-25T01:30:00Z'),
  );
  assert.deepEqual(resolveTicketSaleTime(start, event), start);
  assert.equal(resolveTicketSaleTime(null, event), null);
  assert.ok(
    Number.isNaN(resolveTicketSaleTime({ minutesBeforeStart: 60 }, { _id: 'x' } as any)!.getTime()),
  );
});

test('the sale rules of a product are read from meta.saleRules, unset rules are left out', () => {
  assert.deepEqual(readTicketSaleRules(undefined), {});
  assert.deepEqual(readTicketSaleRules({}), {});
  assert.deepEqual(readTicketSaleRules({ saleRules: null }), {});
  assert.deepEqual(
    readTicketSaleRules({
      saleRules: { onSale: false, salesStart: start, salesEnd: null, maxPerOrder: 4, other: 'x' },
      location: 'Hall',
    }),
    { onSale: false, salesStart: start, maxPerOrder: 4 },
  );
  assert.deepEqual(readTicketSaleRules({ saleRules: { salesEnd: { minutesBeforeStart: 10080 } } }), {
    salesEnd: { minutesBeforeStart: 10080 },
  });
});

test('rules set on a performance win over the defaults of its production', () => {
  assert.deepEqual(
    mergeTicketSaleRules({ onSale: true, salesStart: start, maxPerOrder: 6 }, { maxPerOrder: 2 }),
    { onSale: true, salesStart: start, maxPerOrder: 2 },
  );
  assert.deepEqual(mergeTicketSaleRules({ onSale: true }, {}), { onSale: true });
  assert.deepEqual(mergeTicketSaleRules({}, { onSale: false }), { onSale: false });
});

test('the default rules merge the production rules only for performances of a production', async () => {
  const performance = { _id: 'p', meta: { saleRules: { maxPerOrder: 2 } } } as any;
  const production = {
    _id: 'show',
    tags: [TICKET_PRODUCTION_TAG],
    meta: { saleRules: { salesStart: start, maxPerOrder: 6 } },
  } as any;
  let lookups = 0;
  const getProxy = (proxy: any) => async () => {
    lookups += 1;
    return proxy;
  };

  assert.deepEqual(
    await getDefaultTicketSaleRules({ product: performance, getProxy: getProxy(production) }),
    {
      salesStart: start,
      maxPerOrder: 2,
    },
  );
  // Any other configurable product is not a production: its meta is not read as sale rules
  const proxy = { ...production, tags: ['ticket-proxy'] };
  assert.deepEqual(
    await getDefaultTicketSaleRules({ product: performance, getProxy: getProxy(proxy) }),
    {
      maxPerOrder: 2,
    },
  );
  assert.deepEqual(await getDefaultTicketSaleRules({ product: performance, getProxy: getProxy(null) }), {
    maxPerOrder: 2,
  });

  // Every rule set on the product: the production is not looked up
  lookups = 0;
  const complete = {
    _id: 'p',
    meta: { saleRules: { onSale: true, salesStart: start, salesEnd: start, maxPerOrder: 1 } },
  } as any;
  await getDefaultTicketSaleRules({ product: complete, getProxy: getProxy(production) });
  assert.equal(lookups, 0);
});
