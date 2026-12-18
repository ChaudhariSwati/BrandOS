const test = require('node:test');
const assert = require('node:assert/strict');
const demoStore = require('../src/utils/demoStore');
const { createCreditNote } = require('../src/controllers/creditNoteController');
const { recordInvoicePayment } = require('../src/controllers/assetController');
const { formatCreditNoteNumber } = require('../src/utils/creditNoteNumber');
const { buildInvoiceHtml, generatePdfBuffer } = require('../src/controllers/exportController');
const { calculateInvoiceTotals } = require('../src/utils/gst');
const kit = { colors: ['#fff', '#ff4d4d'], fonts: { heading: 'Poppins', body: 'Inter' } };

function callController(handler, req) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode, body });
      },
    };
    handler(req, res, (error) => resolve({ statusCode, error }));
  });
}

test('formats credit note numbers in the Indian financial year', () => {
  assert.equal(formatCreditNoteNumber(2026, 8), 'CN-2026-27-00008');
});

test('creates one full credit note with the original GST and blocks duplicates', async () => {
  const invoice = demoStore.createDemoAsset({
    type: 'invoice',
    name: 'Invoice for credit note test',
    data: {
      invoiceData: {
        invoiceNumber: 'INV-2026-27-00123',
        customerName: 'Acme Retail',
        isGstEnabled: true,
        gstRate: 18,
        supplierStateCode: '27',
        supplierGstin: '27AAAAA0000A1Z5',
        placeOfSupplyCode: '27',
        lineItems: [{ description: 'Services', quantity: 1, rate: 1000 }],
      },
    },
  });
  const req = {
    params: { id: invoice._id },
    body: { reason: 'Order cancelled' },
    orgId: demoStore.DEMO_ORG._id,
    user: { isDemo: true, _id: demoStore.DEMO_USER._id },
  };
  const response = await callController(createCreditNote, req);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.type, 'credit-note');
  assert.match(response.body.data.invoiceData.creditNoteNumber, /^CN-\d{4}-\d{2}-\d{5}$/);
  assert.equal(response.body.data.invoiceData.originalInvoiceNumber, 'INV-2026-27-00123');
  assert.equal(response.body.data.invoiceData.creditNoteReason, 'Order cancelled');
  assert.equal(response.body.data.invoiceData.amountPaid, 0);
  assert.equal(
    calculateInvoiceTotals(response.body.data.invoiceData).total,
    calculateInvoiceTotals(invoice.data.invoiceData).total,
  );
  assert.equal(demoStore.findDemoAsset(invoice._id).data.invoiceData.paymentStatus, 'reversed');

  const duplicate = await callController(createCreditNote, req);
  assert.equal(duplicate.statusCode, 409);

  const paymentAttempt = await callController(recordInvoicePayment, {
    ...req,
    body: { amount: 10, method: 'cash', paidAt: new Date().toISOString().slice(0, 10) },
  });
  assert.equal(paymentAttempt.statusCode, 409);
});

test('renders credit note references and totals without payment details or a UPI QR', async () => {
  const invoiceData = {
    documentType: 'credit-note',
    creditNoteNumber: 'CN-2026-27-00001',
    originalInvoiceNumber: 'INV-2026-27-00123',
    creditNoteReason: 'Order cancelled',
    creditNoteDate: '2026-12-16',
    sellerUpiId: 'merchant@okaxis',
    supplierName: 'Acme Corp',
    customerName: 'Acme Retail',
    isGstEnabled: false,
    amountPaid: 50,
    lineItems: [{ description: 'Services', quantity: 1, rate: 100 }],
  };
  const html = buildInvoiceHtml(kit, [], { invoiceData }, '');
  assert.match(html, /CREDIT NOTE/);
  assert.match(html, /Original invoice: INV-2026-27-00123/);
  assert.match(html, /Total credit: ₹ 100\.00/);
  assert.doesNotMatch(html, /Balance due|UPI payment QR code/);

  const pdf = await generatePdfBuffer(
    { type: 'credit-note', name: 'Credit Note CN-2026-27-00001' },
    kit,
    { invoiceData },
    [],
  );
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.equal(pdf.includes(Buffer.from('/Subtype /Image')), false);

  const reversedInvoiceData = {
    ...invoiceData,
    documentType: 'invoice',
    invoiceNumber: 'INV-2026-27-00123',
    reversedByCreditNote: 'CN-2026-27-00001',
    paymentStatus: 'reversed',
  };
  const reversedHtml = buildInvoiceHtml(kit, [], { invoiceData: reversedInvoiceData }, 'data:image/png;base64,test');
  assert.match(reversedHtml, /Reversed by credit note: CN-2026-27-00001/);
  assert.doesNotMatch(reversedHtml, /Balance due|UPI payment QR code/);
  const reversedPdf = await generatePdfBuffer(
    { type: 'invoice', name: 'Reversed invoice' },
    kit,
    { invoiceData: reversedInvoiceData },
    [],
  );
  assert.equal(reversedPdf.includes(Buffer.from('/Subtype /Image')), false);
});
