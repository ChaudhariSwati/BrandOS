const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDeliveryChallanData } = require('../src/utils/deliveryChallan');
const { generatePdfBuffer } = require('../src/controllers/exportController');

const validChallan = () => ({
  challanNumber: 'DC-2026-001',
  issueDate: '2026-12-16',
  senderName: 'Acme Supplies',
  senderAddress: 'Mumbai',
  recipientName: 'Buyer Pvt Ltd',
  recipientAddress: 'Pune',
  recipientGstin: '27AAAAA0000A1Z5',
  reason: 'job_work',
  referenceNumber: 'PO-123',
  vehicleNumber: 'MH01AB1234',
  transporterName: 'Fast Freight',
  transportDocumentNumber: 'LR-456',
  terms: 'Return unused goods.',
  lineItems: [{ description: 'Steel parts', quantity: 12, unit: 'pcs', hsnCode: '7208' }],
});

test('validates and normalizes delivery challan fields', () => {
  const result = validateDeliveryChallanData(validChallan());

  assert.equal(result.error, undefined);
  assert.equal(result.value.challanNumber, 'DC-2026-001');
  assert.equal(result.value.recipientGstin, '27AAAAA0000A1Z5');
  assert.equal(result.value.vehicleNumber, 'MH01AB1234');
  assert.equal(result.value.lineItems[0].quantity, 12);
});

test('rejects invalid recipient GSTIN, date, and item quantities', () => {
  const invalidGstin = validateDeliveryChallanData({ ...validChallan(), recipientGstin: 'wrong' });
  assert.match(invalidGstin.error, /GSTIN/);

  const invalidDate = validateDeliveryChallanData({ ...validChallan(), issueDate: '2026-02-30' });
  assert.match(invalidDate.error, /date/);

  const invalidQuantity = validateDeliveryChallanData({
    ...validChallan(),
    lineItems: [{ description: 'Steel parts', quantity: 0 }],
  });
  assert.match(invalidQuantity.error, /quantity/);
});

test('generates a branded delivery challan PDF', async () => {
  const { value } = validateDeliveryChallanData(validChallan());
  const pdf = await generatePdfBuffer(
    { type: 'delivery-challan', name: 'Dispatch 1' },
    { name: 'Acme Brand', colors: ['#FFFFFF', '#111111'], fonts: {} },
    { deliveryChallan: value },
    [],
  );

  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});
