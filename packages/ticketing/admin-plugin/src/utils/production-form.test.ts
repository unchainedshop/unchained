import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fromTicketSaleRules,
  toCreateTicketProductionInput,
  toTicketSaleRulesInput,
  toUpdateTicketProductionInput,
  performanceFormValues,
  toTicketPerformanceInput,
} from './production-form.ts';

const shop = { locale: 'de' };

test('the sale rules form keeps unset rules unset, inherit clears them', () => {
  const values = fromTicketSaleRules({
    onSale: false,
    salesStart: { at: '2026-10-01T08:00:00.000Z', minutesBeforeStart: null },
    salesEnd: null,
    maxPerOrder: 4,
  });
  assert.equal(values.onSale, 'closed');
  assert.equal(values.maxPerOrder, '4');
  assert.equal(values.salesEndMode, 'at');
  assert.equal(values.salesEnd, '');
  assert.deepEqual(toTicketSaleRulesInput(values), {
    input: {
      onSale: false,
      salesStart: { at: new Date(values.salesStart).toISOString() },
      salesEnd: null,
      maxPerOrder: 4,
    },
  });
  assert.deepEqual(
    toTicketSaleRulesInput({ onSale: 'inherit', salesStart: '', salesEnd: '', maxPerOrder: '' }),
    { input: { onSale: null, salesStart: null, salesEnd: null, maxPerOrder: null } },
  );
  assert.deepEqual(
    toTicketSaleRulesInput({
      onSale: 'open',
      salesStart: 'soon',
      salesEndMode: 'beforeStart',
      salesEndMinutes: '1.5',
      maxPerOrder: '1.5',
    }),
    { errors: ['salesStart', 'salesEndMinutes', 'maxPerOrder'] },
  );
});

test('a sale time relative to the start keeps its minutes, also after the start', () => {
  const values = fromTicketSaleRules({
    salesStart: { at: null, minutesBeforeStart: 43200 },
    salesEnd: { at: null, minutesBeforeStart: -30 },
  });
  assert.equal(values.salesStartMode, 'beforeStart');
  assert.equal(values.salesStartMinutes, '43200');
  assert.equal(values.salesEndMinutes, '-30');
  const result = toTicketSaleRulesInput(values);
  assert.ok('input' in result);
  assert.deepEqual(result.input.salesStart, { minutesBeforeStart: 43200 });
  assert.deepEqual(result.input.salesEnd, { minutesBeforeStart: -30 });
  assert.deepEqual(toTicketSaleRulesInput({ ...values, salesEndMinutes: '-2147483649' }), {
    errors: ['salesEndMinutes'],
  });
});

test('a new production is created from its title, subtitle, tags and location', () => {
  // The admin-ui form turns blank fields into null
  assert.deepEqual(
    toCreateTicketProductionInput(
      { title: ' Hamlet ', subtitle: null, tags: ['organizer-a'], location: 'Grosse Bühne' },
      shop,
    ),
    {
      input: {
        texts: [{ locale: 'de', title: 'Hamlet' }],
        tags: ['organizer-a'],
        location: 'Grosse Bühne',
      },
    },
  );
  assert.deepEqual(toCreateTicketProductionInput({ title: null, tags: null }, shop), {
    errors: ['title'],
  });
});

test('the event form sends every detail and sale rule, blanks clear them', () => {
  assert.deepEqual(
    toUpdateTicketProductionInput({
      location: null,
      durationMinutes: '150',
      doorsOpenMinutesBefore: null,
      onSale: 'open',
      salesStart: null,
      salesEnd: '',
      maxPerOrder: '6',
    }),
    {
      input: {
        location: null,
        durationMinutes: 150,
        doorsOpenMinutesBefore: null,
        saleRules: {
          onSale: true,
          salesStart: null,
          salesEnd: null,
          maxPerOrder: 6,
        },
      },
    },
  );
  assert.deepEqual(
    toUpdateTicketProductionInput({ durationMinutes: 'long', onSale: 'inherit', maxPerOrder: '1.5' }),
    { errors: ['durationMinutes', 'maxPerOrder'] },
  );
});

test('a performance form shows its own values; blank details are taken from the production', () => {
  const row = {
    startsAt: '2026-11-01T18:00:00.000Z',
    cells: {
      adult: {
        _id: 'a',
        contractConfiguration: { supply: 100 },
        catalogPrice: { amount: 4500, currencyCode: 'CHF' },
        event: {
          location: 'Studio',
          durationMinutes: 150,
          overridden: ['location'],
          ownSaleRules: { maxPerOrder: 2 },
        },
      },
      reduced: {
        _id: 'b',
        contractConfiguration: { supply: 20 },
        catalogPrice: { amount: 2500, currencyCode: 'CHF' },
        event: { location: 'Studio', overridden: ['location'], ownSaleRules: {} },
      },
    },
    products: [],
  };
  const values = performanceFormValues(row, ['adult', 'reduced']);
  assert.equal(values.location, 'Studio');
  assert.equal(values.durationMinutes, '', 'inherited');
  assert.equal(values.saleRules.maxPerOrder, '2');
  assert.deepEqual(values.tickets, {
    adult: { supply: '100' },
    reduced: { supply: '20' },
  });

  // Only what changed is sent; a blank detail goes back to the production value
  const changed = {
    ...values,
    location: '',
    tickets: { ...values.tickets, reduced: { supply: '10' } },
  };
  assert.deepEqual(toTicketPerformanceInput(changed, values), {
    input: {
      location: null,
      tickets: [{ category: 'reduced', supply: 10 }],
    },
  });
  // A new start reschedules
  const moved = { ...values, startsAt: '2026-11-03T20:00' };
  const movedResult = toTicketPerformanceInput(moved, values);
  assert.ok('input' in movedResult);
  assert.deepEqual(movedResult.input, { startsAt: new Date('2026-11-03T20:00').toISOString() });
  assert.deepEqual(
    toTicketPerformanceInput({ ...values, saleRules: { ...values.saleRules, maxPerOrder: '' } }, values),
    { input: { saleRules: { maxPerOrder: null } } },
  );
  assert.deepEqual(
    toTicketPerformanceInput(
      { ...values, tickets: { adult: { supply: '0' }, reduced: { supply: '-1' } } },
      values,
    ),
    {
      input: {
        tickets: [
          { category: 'adult', supply: 0 },
          { category: 'reduced', supply: -1 },
        ],
      },
    },
  );
});

test('a new performance sends its start and the values that differ from the categories', () => {
  const values = { ...performanceFormValues(null, ['adult']), startsAt: '2026-12-01T19:00' };
  assert.deepEqual(values.tickets, { adult: { supply: '' } });
  assert.deepEqual(toTicketPerformanceInput(values, null), {
    input: {
      startsAt: new Date('2026-12-01T19:00').toISOString(),
      saleRules: {
        onSale: null,
        salesStart: null,
        salesEnd: null,
        maxPerOrder: null,
      },
    },
  });
  assert.deepEqual(toTicketPerformanceInput({ ...values, startsAt: '' }, null), {
    errors: ['startsAt'],
  });
});
