const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePartyData, validateLedgerEntryData } = require('../src/utils/crm');
const demoStore = require('../src/utils/demoStore');

test('validates party contact and GSTIN details', () => {
  const result = validatePartyData({
    type: 'customer',
    name: 'Acme Retail',
    email: 'accounts@acme.example',
    phone: '+91 98765 43210',
    gstin: '27AAAAA0000A1Z5',
    billingAddress: 'Mumbai',
  });
  assert.equal(result.error, undefined);
  assert.equal(result.value.gstin, '27AAAAA0000A1Z5');
  assert.match(validatePartyData({ type: 'customer', name: 'Bad GSTIN', gstin: 'bad' }).error, /GSTIN/);
});

test('validates debit and credit ledger entries', () => {
  const debit = validateLedgerEntryData({
    direction: 'debit',
    amount: '1250.50',
    entryDate: '2026-12-17',
    description: 'Invoice balance',
  });
  assert.equal(debit.error, undefined);
  assert.equal(debit.value.amount, 1250.5);
  assert.match(validateLedgerEntryData({ direction: 'sideways', amount: 10, entryDate: '2026-12-17' }).error, /debit or credit/);
  assert.match(validateLedgerEntryData({ direction: 'credit', amount: 0, entryDate: '2026-12-17' }).error, /greater than zero/);
});

test('demo party and ledger helpers maintain organization state', () => {
  const party = demoStore.createDemoParty({
    type: 'vendor',
    name: 'Test Vendor',
    email: 'vendor@example.com',
    phone: '',
    gstin: '',
    billingAddress: '',
    shippingAddress: '',
    notes: '',
  });
  assert.equal(party.type, 'vendor');
  const entry = demoStore.createDemoLedgerEntry(party._id, {
    direction: 'debit',
    amount: 500,
    entryDate: new Date('2026-12-17T00:00:00.000Z'),
  });
  assert.equal(demoStore.getDemoLedger(party._id)[0]._id, entry._id);
});
