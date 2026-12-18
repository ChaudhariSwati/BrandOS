const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePurchaseOrderData, calculatePurchaseOrderTotals } = require('../src/utils/purchaseOrder');
const { generatePdfBuffer } = require('../src/controllers/exportController');

const validPo = () => ({
  poNumber: 'PO-2026-001',
  vendorName: 'Office Supplies Ltd',
  vendorEmail: 'sales@supplier.example',
  vendorAddress: 'Delhi',
  shipTo: 'Mumbai warehouse',
  issueDate: '2026-12-17',
  expectedDate: '2026-12-24',
  discountPercent: 10,
  terms: 'Net 30',
  status: 'draft',
  lineItems: [{ description: 'Packing boxes', hsnCode: '4819', unit: 'pcs', quantity: 100, rate: 12 }],
});

test('validates and calculates purchase order totals', () => {
  const result = validatePurchaseOrderData(validPo());
  assert.equal(result.error, undefined);
  assert.deepEqual(calculatePurchaseOrderTotals(result.value), { subtotal: 1200, discount: 120, total: 1080 });
});

test('rejects invalid purchase order dates and quantities', () => {
  assert.match(validatePurchaseOrderData({ ...validPo(), poNumber: '' }).error, /number is required/i);
  assert.match(validatePurchaseOrderData({ ...validPo(), expectedDate: '2026-12-01' }).error, /cannot be before/i);
  assert.match(validatePurchaseOrderData({ ...validPo(), lineItems: [{ description: 'Box', quantity: 0, rate: 10 }] }).error, /quantity/);
});

test('generates a purchase order PDF', async () => {
  const { value } = validatePurchaseOrderData(validPo());
  const pdf = await generatePdfBuffer(
    { type: 'purchase-order', name: 'PO-2026-001' },
    { name: 'Acme Brand', colors: ['#fff', '#111'], fonts: {} },
    { purchaseOrder: value },
    [],
  );
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
});
