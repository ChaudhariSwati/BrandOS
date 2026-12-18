const test = require('node:test');
const assert = require('node:assert/strict');
const { validateUpiId, createUpiPaymentUri } = require('../src/utils/upi');
const { generatePdfBuffer } = require('../src/controllers/exportController');

test('validates UPI IDs and encodes a payment request for the outstanding amount', () => {
  assert.equal(validateUpiId('merchant@okaxis').error, undefined);
  assert.match(validateUpiId('not-a-upi-id').error, /valid UPI ID/);
  const uri = createUpiPaymentUri({
    upiId: 'merchant@okaxis',
    payeeName: 'Acme & Co',
    amount: 125.5,
    invoiceNumber: 'INV-2026-27-00001',
  });
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, 'upi:');
  assert.equal(parsed.searchParams.get('pa'), 'merchant@okaxis');
  assert.equal(parsed.searchParams.get('pn'), 'Acme & Co');
  assert.equal(parsed.searchParams.get('am'), '125.50');
  assert.equal(parsed.searchParams.get('cu'), 'INR');
  assert.equal(parsed.searchParams.get('tn'), 'INV-2026-27-00001');
  assert.equal(createUpiPaymentUri({ upiId: '', amount: 50 }), null);
});

test('renders invoice PDFs with a configured UPI QR payment link', async () => {
  const pdf = await generatePdfBuffer(
    { type: 'invoice', name: 'Invoice INV-2026-27-00001' },
    { colors: ['#fff', '#ff4d4d'], fonts: { heading: 'Poppins', body: 'Inter' } },
    {
      invoiceData: {
        invoiceNumber: 'INV-2026-27-00001',
        supplierName: 'Acme Corp',
        sellerUpiId: 'acme@okaxis',
        isGstEnabled: false,
        amountPaid: 25,
        paymentStatus: 'partial',
        lineItems: [{ description: 'Services', quantity: 1, rate: 100 }],
      },
    },
    [],
  );
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.includes(Buffer.from('/Subtype /Image')));
});
