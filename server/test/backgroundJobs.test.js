const test = require('node:test');
const assert = require('node:assert/strict');
const BackgroundJob = require('../src/models/BackgroundJob');

test('background job model requires organization, type, and valid status', () => {
  const valid = new BackgroundJob({
    org: '507f1f77bcf86cd799439012',
    type: 'email_delivery',
    payload: { to: 'accounts@example.com' },
  });
  assert.equal(valid.validateSync(), undefined);
  assert.equal(valid.status, 'pending');
  assert.equal(valid.attempts, 0);
});

test('background job rejects unsupported types', () => {
  const invalid = new BackgroundJob({
    org: '507f1f77bcf86cd799439012',
    type: 'arbitrary_code',
  });
  const error = invalid.validateSync();
  assert.equal(error.errors.type instanceof Error, true);
});
