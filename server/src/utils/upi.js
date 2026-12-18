const UPI_ID_PATTERN = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

function validateUpiId(value) {
  const upiId = typeof value === 'string' ? value.trim() : '';
  if (upiId && !UPI_ID_PATTERN.test(upiId)) return { error: 'Enter a valid UPI ID, such as business@bank.' };
  return { value: upiId };
}

function createUpiPaymentUri({ upiId, payeeName, amount, invoiceNumber }) {
  const validatedUpiId = validateUpiId(upiId);
  if (validatedUpiId.error || !validatedUpiId.value || !Number.isFinite(amount) || amount <= 0) return null;
  const params = new URLSearchParams({
    pa: validatedUpiId.value,
    pn: String(payeeName || 'Business').slice(0, 100),
    am: amount.toFixed(2),
    cu: 'INR',
    tn: String(invoiceNumber || 'Invoice payment').slice(0, 100),
  });
  return `upi://pay?${params.toString()}`;
}

module.exports = { validateUpiId, createUpiPaymentUri };
