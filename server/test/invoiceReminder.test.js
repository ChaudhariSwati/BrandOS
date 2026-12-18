const test = require('node:test');
const assert = require('node:assert/strict');
const { buildInvoicePaymentReminder } = require('../src/utils/invoiceReminder');

const invoice = (overrides = {}) => ({
  invoiceNumber: 'INV-2026-27-00001',
  customerEmail: 'customer@example.com',
  customerName: '<Acme & Co>',
  sellerUpiId: 'merchant@okaxis',
  isGstEnabled: false,
  amountPaid: 25,
  lineItems: [{ description: 'Services', quantity: 1, rate: 100 }],
  ...overrides,
});

test('builds a reminder for the outstanding balance and includes an escaped UPI payment link', () => {
  const result = buildInvoicePaymentReminder(invoice(), '<Brand & Co>');
  assert.equal(result.error, undefined);
  assert.equal(result.value.to, 'customer@example.com');
  assert.match(result.value.text, /INR 75\.00/);
  assert.match(result.value.html, /upi:\/\/pay\?/);
  assert.match(result.value.html, /&lt;Acme &amp; Co&gt;/);
  assert.match(result.value.html, /&lt;Brand &amp; Co&gt;/);
});

test('rejects invalid customer email and invoices with no outstanding balance', () => {
  assert.equal(buildInvoicePaymentReminder(invoice({ customerEmail: 'invalid' }), 'Brand').status, 400);
  assert.equal(buildInvoicePaymentReminder(invoice({ amountPaid: 100 }), 'Brand').status, 409);
});
