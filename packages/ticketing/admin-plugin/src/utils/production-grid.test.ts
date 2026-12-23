import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPerformanceGrid, ticketsAffectedByReschedule } from './production-grid.ts';

test('a rescheduled date has a known sales total only when every category provides a count', () => {
  const startsAt = '2030-01-01T19:00:00Z';
  const moved = '2030-01-02T19:00:00Z';
  const row = (...counts: (number | null)[]) => ({
    startsAt,
    cells: {},
    products: counts.map((soldTickets) => ({ event: { soldTickets } })),
    cancelled: false,
  });
  assert.equal(ticketsAffectedByReschedule(row(0, 0), moved), 0);
  assert.equal(ticketsAffectedByReschedule(row(1, 2), moved), 3);
  assert.equal(ticketsAffectedByReschedule(row(3, null), moved), null);
  assert.equal(ticketsAffectedByReschedule({ ...row(), products: [{ event: {} }] }, moved), null);
  assert.equal(ticketsAffectedByReschedule(row(null), moved), null);
  assert.equal(ticketsAffectedByReschedule(row(null), startsAt), 0);
  assert.equal(ticketsAffectedByReschedule(row(3), '2030-01-01T20:00:00+01:00'), 0);
  assert.equal(ticketsAffectedByReschedule(row(null)), 0);
  assert.equal(ticketsAffectedByReschedule(null, moved), 0);
});

const assignment = (slot: string, category: string | null, _id: string) => ({
  vectors: [
    { variation: { key: 'slot' }, option: { value: slot } },
    ...(category ? [{ variation: { key: 'category' }, option: { value: category } }] : []),
  ],
  product: { _id },
});

test('the performances of a production become rows by start and columns by category', () => {
  const grid = buildPerformanceGrid({
    ticketProduction: { categories: [{ code: 'adult' }, { code: 'reduced' }] },
    assignments: [
      assignment('2026-11-02T18:00:00.000Z', 'reduced', 'd'),
      assignment('2026-11-01T18:00:00.000Z', 'adult', 'a'),
      assignment('2026-11-01T18:00:00.000Z', 'reduced', 'b'),
      assignment('2026-11-02T18:00:00.000Z', 'adult', 'c'),
    ],
  });
  assert.deepEqual(grid.columns, ['adult', 'reduced']);
  assert.deepEqual(
    grid.rows.map(({ startsAt, cells }) => [startsAt, cells.adult?._id, cells.reduced?._id]),
    [
      ['2026-11-01T18:00:00.000Z', 'a', 'b'],
      ['2026-11-02T18:00:00.000Z', 'c', 'd'],
    ],
  );
});

test('a production without categories has one column', () => {
  const grid = buildPerformanceGrid({
    ticketProduction: { categories: [] },
    assignments: [assignment('2026-11-01T18:00:00.000Z', null, 'a')],
  });
  assert.deepEqual(grid.columns, [null]);
  assert.equal(grid.rows[0].cells[''], undefined);
  assert.equal(grid.rows[0].products[0]._id, 'a');
  assert.deepEqual(buildPerformanceGrid(null), { columns: [null], rows: [] });
});

test('a date is cancelled when all its categories are', () => {
  const event = (slot: string, category: string, isCanceled: boolean) => ({
    ...assignment(slot, category, category),
    product: { _id: category, event: { isCanceled } },
  });
  const grid = buildPerformanceGrid({
    ticketProduction: { categories: [{ code: 'adult' }, { code: 'reduced' }] },
    assignments: [
      event('2026-11-01T18:00:00.000Z', 'adult', true),
      event('2026-11-01T18:00:00.000Z', 'reduced', true),
      event('2026-11-02T18:00:00.000Z', 'adult', true),
      event('2026-11-02T18:00:00.000Z', 'reduced', false),
    ],
  });
  assert.deepEqual(
    grid.rows.map(({ cancelled }) => cancelled),
    [true, false],
  );
});
