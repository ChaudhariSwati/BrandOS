const test = require('node:test');
const assert = require('node:assert/strict');
const { recordInvoicePayment } = require('../src/controllers/assetController');
const demoStore = require('../src/utils/demoStore');

function callPayment(invoiceId, body) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const req = {
      params: { id: invoiceId },
      body,
      orgId: demoStore.DEMO_ORG._id,
      user: { isDemo: true, _id: demoStore.DEMO_USER._id },
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ statusCode, data });
      },
    };
    recordInvoicePayment(req, res, (error) => resolve({ statusCode, error }));
  });
}

test('records partial and full invoice payments and prevents overpayment', async () => {
  const invoice = demoStore.createDemoAsset({
    type: 'invoice',
    name: 'Payment test invoice',
    data: {
      invoiceData: {
        isGstEnabled: false,
        lineItems: [{ description: 'Services', quantity: 1, rate: 1000 }],
        amountPaid: 0,
        paymentStatus: 'unpaid',
        payments: [],
      },
    },
  });

  const invalidDate = await callPayment(invoice._id, {
    amount: 100,
    method: 'upi',
    paidAt: '2026-02-30',
  });
  assert.equal(invalidDate.statusCode, 400);

  const partial = await callPayment(invoice._id, {
    amount: 400,
    method: 'upi',
    paidAt: '2026-12-16',
    reference: 'UPI-101',
  });
  assert.equal(partial.statusCode, 201);
  assert.equal(partial.data.data.invoiceData.paymentStatus, 'partial');
  assert.equal(partial.data.data.invoiceData.amountPaid, 400);
  assert.equal(partial.data.data.invoiceData.payments.length, 1);

  const overpayment = await callPayment(invoice._id, {
    amount: 601,
    method: 'cash',
    paidAt: '2026-12-16',
  });
  assert.equal(overpayment.statusCode, 400);

  const paid = await callPayment(invoice._id, {
    amount: 600,
    method: 'bank_transfer',
    paidAt: '2026-12-16',
  });
  assert.equal(paid.statusCode, 201);
  assert.equal(paid.data.data.invoiceData.paymentStatus, 'paid');
  assert.equal(paid.data.data.invoiceData.amountPaid, 1000);
});
