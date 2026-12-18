const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getNextOccurrence,
  validateRecurringSchedule,
} = require('../src/utils/recurringInvoice');

test('advances monthly schedules using the original day and clamps short months', () => {
  const firstFebruary = getNextOccurrence({
    nextRunAt: new Date('2024-01-31T00:00:00.000Z'),
    frequency: 'monthly',
    anchorDay: 31,
  });
  assert.equal(firstFebruary.toISOString().slice(0, 10), '2024-02-29');
  const march = getNextOccurrence({
    nextRunAt: firstFebruary,
    frequency: 'monthly',
    anchorDay: 31,
  });
  assert.equal(march.toISOString().slice(0, 10), '2024-03-31');
});

test('advances yearly leap-day schedules and validates date ranges', () => {
  const next = getNextOccurrence({
    nextRunAt: new Date('2024-02-29T00:00:00.000Z'),
    frequency: 'yearly',
    anchorDay: 29,
    anchorMonth: 1,
  });
  assert.equal(next.toISOString().slice(0, 10), '2025-02-28');

  const now = new Date('2026-12-16T21:00:00.000Z');
  assert.equal(validateRecurringSchedule({
    frequency: 'monthly',
    nextRunAt: '2026-12-16',
    endsAt: '2027-01-01',
  }, now).error, undefined);
  assert.match(validateRecurringSchedule({
    frequency: 'monthly',
    nextRunAt: '2026-02-30',
  }, now).error, /valid first run date/);
  assert.match(validateRecurringSchedule({
    frequency: 'yearly',
    nextRunAt: '2027-01-01',
    endsAt: '2026-12-31',
  }, now).error, /end date/);
  assert.match(validateRecurringSchedule(undefined, now).error, /monthly or yearly/);
});
