const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateSellerTaxProfile,
  validateInvoiceTaxData,
  calculateInvoiceTotals,
} = require('../src/utils/gst');
const { generatePdfBuffer } = require('../src/controllers/exportController');

const invoiceData = (overrides = {}) => ({
  isGstEnabled: true,
  gstRate: 18,
  supplierStateCode: '27',
  supplierGstin: '27AAAAA0000A1Z5',
  placeOfSupplyCode: '27',
  discountPercent: 10,
  lineItems: [{ description: 'Services', quantity: 1, rate: 10000 }],
  ...overrides,
});

test('splits intra-state GST into CGST and SGST after discount', () => {
  const totals = calculateInvoiceTotals(invoiceData());
  assert.deepEqual(totals, {
    subtotal: 10000,
    discount: 1000,
    taxableSubtotal: 9000,
    cgst: 810,
    sgst: 810,
    igst: 0,
    gstRate: 18,
    taxType: 'cgst-sgst',
    total: 10620,
  });
});

test('charges IGST for inter-state supply without CGST or SGST', () => {
  const totals = calculateInvoiceTotals(invoiceData({ placeOfSupplyCode: '29' }));
  assert.equal(totals.taxType, 'igst');
  assert.equal(totals.igst, 1620);
  assert.equal(totals.cgst, 0);
  assert.equal(totals.sgst, 0);
  assert.equal(totals.total, 10620);
});

test('validates seller GSTIN state and requires complete taxable invoice details', () => {
  assert.match(validateSellerTaxProfile({ stateCode: '27', gstin: '29AAAAA0000A1Z5' }).error, /must match/i);
  assert.match(validateInvoiceTaxData(invoiceData({ placeOfSupplyCode: '' })).error, /supplier state.*place of supply/i);
  assert.match(validateInvoiceTaxData(invoiceData({ gstRate: 9 })).error, /GST rate must be/);
  assert.equal(validateInvoiceTaxData(invoiceData()).error, undefined);
  assert.equal(validateInvoiceTaxData(invoiceData({ gstRate: 40 })).error, undefined);
});

test('renders an invoice PDF with an inter-state GST calculation', async () => {
  const pdf = await generatePdfBuffer(
    { type: 'invoice', name: 'Invoice - Acme Retail' },
    { colors: ['#fff', '#ff4d4d'], fonts: { heading: 'Poppins', body: 'Inter' } },
    { invoiceData: invoiceData({ placeOfSupplyCode: '29' }) },
    [],
  );
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
});
