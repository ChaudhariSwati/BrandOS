const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateQuotationData,
  calculateQuotationTotals,
  quotationToInvoiceData,
} = require('../src/utils/quotation');
const { generatePdfBuffer } = require('../src/controllers/exportController');
const {
  convertQuoteToOrder,
  convertOrderToInvoice,
} = require('../src/controllers/assetController');
const demoStore = require('../src/utils/demoStore');

const validQuotation = () => ({
  customerName: 'Acme Retail',
  customerEmail: 'accounts@acme.example',
  customerAddress: 'Mumbai',
  issueDate: '2026-12-16',
  validUntil: '2027-01-15',
  discountPercent: 10,
  terms: 'Payment due within 15 days.',
  lineItems: [
    { description: 'Design services', quantity: 2, rate: 1000 },
    { description: 'Setup', quantity: 1, rate: 500 },
  ],
});

test('validates required quotation fields and rejects invalid dates or amounts', () => {
  assert.match(validateQuotationData({ ...validQuotation(), customerName: '' }).error, /Customer name is required/);
  assert.match(validateQuotationData({ ...validQuotation(), validUntil: '2026-02-30' }).error, /validity date must be a valid date/i);
  assert.match(validateQuotationData({ ...validQuotation(), discountPercent: 101 }).error, /between 0 and 100/);
  assert.match(validateQuotationData({ ...validQuotation(), lineItems: [] }).error, /between 1 and 100 line items/);
});

test('calculates quotation discounts and carries them into a draft invoice', () => {
  const { value, error } = validateQuotationData(validQuotation());
  assert.equal(error, undefined);
  assert.deepEqual(calculateQuotationTotals(value), { subtotal: 2500, discount: 250, total: 2250 });
  const invoiceData = quotationToInvoiceData(value);
  assert.equal(invoiceData.discountPercent, 10);
  assert.equal(invoiceData.lineItems[0].rate, 1000);
  assert.equal(invoiceData.customerName, 'Acme Retail');
});

function callController(handler, id) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const req = {
      params: { id },
      orgId: demoStore.DEMO_ORG._id,
      user: { isDemo: true, _id: demoStore.DEMO_USER._id },
    };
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

test('converts an accepted quotation to a sales order and then an invoice once', async () => {
  const { value } = validateQuotationData(validQuotation());
  const quote = demoStore.createDemoAsset({
    type: 'quotation',
    name: 'Quotation - Acme Retail',
    data: { quoteData: { ...value, status: 'accepted' } },
  });

  const orderResponse = await callController(convertQuoteToOrder, quote._id);
  assert.equal(orderResponse.statusCode, 201);
  assert.equal(orderResponse.body.type, 'sales-order');
  assert.equal(demoStore.findDemoAsset(quote._id).data.quoteData.status, 'converted');

  const invoiceResponse = await callController(convertOrderToInvoice, orderResponse.body._id);
  assert.equal(invoiceResponse.statusCode, 201);
  assert.equal(invoiceResponse.body.type, 'invoice');
  assert.match(invoiceResponse.body.data.invoiceData.invoiceNumber, /^INV-\d{4}-\d{2}-\d{5}$/);
  assert.equal(invoiceResponse.body.data.invoiceData.discountPercent, 10);
  assert.equal(invoiceResponse.body.data.invoiceData.lineItems[0].rate, 1000);
  assert.equal(invoiceResponse.body.data.invoiceData.supplierName, demoStore.DEMO_ORG.name);
  assert.equal(invoiceResponse.body.data.invoiceData.sellerUpiId, demoStore.DEMO_ORG.sellerUpiId);

  const repeatedConversion = await callController(convertQuoteToOrder, quote._id);
  assert.equal(repeatedConversion.statusCode, 409);
  const repeatedInvoiceConversion = await callController(convertOrderToInvoice, orderResponse.body._id);
  assert.equal(repeatedInvoiceConversion.statusCode, 409);
});

test('renders a quotation PDF with the validated line items', async () => {
  const { value } = validateQuotationData(validQuotation());
  const pdf = await generatePdfBuffer(
    { type: 'quotation', name: 'Quotation - Acme Retail' },
    { name: 'Acme Brand', colors: ['#fff', '#ff4d4d'], fonts: { heading: 'Poppins', body: 'Inter' } },
    { quoteData: value },
    [],
  );
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
});
