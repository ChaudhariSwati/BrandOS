const test = require('node:test');
const assert = require('node:assert/strict');
const { runRecurringInvoiceCron } = require('../src/controllers/recurringInvoiceController');

async function invokeCron(authorization) {
  let statusCode = 200;
  let error;
  const req = { get: () => authorization };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };
  await runRecurringInvoiceCron(req, res, (nextError) => { error = nextError; });
  return { statusCode, error };
}

test('requires a configured cron secret and rejects unauthorized requests before database work', async () => {
  const previousSecret = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    const missingSecret = await invokeCron('');
    assert.equal(missingSecret.statusCode, 503);
    assert.match(missingSecret.error.message, /CRON_SECRET/);

    process.env.CRON_SECRET = 'local-test-cron-secret';
    const unauthorized = await invokeCron('Bearer invalid');
    assert.equal(unauthorized.statusCode, 401);
    assert.match(unauthorized.error.message, /Unauthorized/);
  } finally {
    if (previousSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousSecret;
  }
});
