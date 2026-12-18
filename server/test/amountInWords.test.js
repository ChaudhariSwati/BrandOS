const test = require('node:test');
const assert = require('node:assert/strict');
const { amountInIndianWords } = require('../src/utils/amountInWords');

test('formats Indian rupee amounts with lakh and crore groups', () => {
  assert.equal(
    amountInIndianWords(12345678.9),
    'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Ninety Paise Only',
  );
  assert.equal(amountInIndianWords(100000), 'Rupees One Lakh Only');
});

test('handles zero, singular rupees, paise, and rounding', () => {
  assert.equal(amountInIndianWords(0), 'Rupees Zero Only');
  assert.equal(amountInIndianWords(1), 'Rupee One Only');
  assert.equal(amountInIndianWords(101.05), 'Rupees One Hundred One and Five Paise Only');
  assert.equal(amountInIndianWords(999.999), 'Rupees One Thousand Only');
});

test('rejects non-finite amounts', () => {
  assert.throws(() => amountInIndianWords(Number.POSITIVE_INFINITY), /finite number/);
});
