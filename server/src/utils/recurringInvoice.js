const FREQUENCIES = new Set(['monthly', 'yearly']);

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function validateRecurringSchedule(input, now = new Date()) {
  const frequency = input?.frequency;
  const nextRunAt = parseDateOnly(input?.nextRunAt);
  const endsAtValue = input?.endsAt;
  const endsAt = endsAtValue ? parseDateOnly(endsAtValue) : null;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (!FREQUENCIES.has(frequency)) return { error: 'Choose monthly or yearly recurrence.' };
  if (!nextRunAt || nextRunAt < today) return { error: 'Choose a valid first run date that is today or later.' };
  if (endsAtValue && !endsAt) return { error: 'Enter a valid recurrence end date.' };
  if (endsAt && endsAt < nextRunAt) return { error: 'The end date must be on or after the first run date.' };

  return {
    value: {
      frequency,
      nextRunAt,
      endsAt,
      anchorDay: nextRunAt.getUTCDate(),
      anchorMonth: nextRunAt.getUTCMonth(),
    },
  };
}

function getNextOccurrence({ nextRunAt, frequency, anchorDay, anchorMonth }) {
  const current = new Date(nextRunAt);
  const day = Math.max(1, Math.min(31, Number(anchorDay) || current.getUTCDate()));
  if (frequency === 'monthly') {
    const year = current.getUTCFullYear() + (current.getUTCMonth() === 11 ? 1 : 0);
    const month = (current.getUTCMonth() + 1) % 12;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
  }
  if (frequency === 'yearly') {
    const year = current.getUTCFullYear() + 1;
    const month = Math.max(0, Math.min(11, Number(anchorMonth) || 0));
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
  }
  throw new Error('Unsupported recurrence frequency.');
}

module.exports = { FREQUENCIES, parseDateOnly, validateRecurringSchedule, getNextOccurrence };
