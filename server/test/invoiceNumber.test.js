const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatInvoiceNumber,
  getFinancialYearStart,
  allocateInvoiceNumber,
} = require('../src/utils/invoiceNumber');

test('formats invoice numbers with the Indian financial year and padded sequence', () => {
  assert.equal(formatInvoiceNumber(2026, 1), 'INV-2026-27-00001');
  assert.equal(getFinancialYearStart(new Date('2027-03-31T23:59:59Z')), 2026);
  assert.equal(getFinancialYearStart(new Date('2027-04-01T00:00:00Z')), 2027);
});

test('allocates distinct in-memory demo invoice numbers per financial year', async () => {
  const first = await allocateInvoiceNumber({ isDemo: true, now: new Date('2032-04-01T00:00:00Z') });
  const second = await allocateInvoiceNumber({ isDemo: true, now: new Date('2032-04-02T00:00:00Z') });
  const nextYear = await allocateInvoiceNumber({ isDemo: true, now: new Date('2033-04-01T00:00:00Z') });
  assert.equal(first, 'INV-2032-33-00001');
  assert.equal(second, 'INV-2032-33-00002');
  assert.equal(nextYear, 'INV-2033-34-00001');
});
