const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

function validatePartyData(data) {
  if (!data || typeof data !== 'object') return { error: 'Party details are required.' };
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const gstin = typeof data.gstin === 'string' ? data.gstin.trim().toUpperCase() : '';
  const billingAddress = typeof data.billingAddress === 'string' ? data.billingAddress.trim() : '';
  const shippingAddress = typeof data.shippingAddress === 'string' ? data.shippingAddress.trim() : '';
  const notes = typeof data.notes === 'string' ? data.notes.trim() : '';
  if (!['customer', 'vendor', 'both'].includes(data.type)) return { error: 'Choose customer, vendor, or both.' };
  if (!name || name.length > 160) return { error: 'Party name is required and must be 160 characters or fewer.' };
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { error: 'Enter a valid email address.' };
  if (phone.length > 30) return { error: 'Phone number must be 30 characters or fewer.' };
  if (gstin && (!GSTIN_PATTERN.test(gstin))) return { error: 'Enter a valid GSTIN.' };
  if (billingAddress.length > 1000 || shippingAddress.length > 1000) return { error: 'Addresses must be 1,000 characters or fewer.' };
  if (notes.length > 2000) return { error: 'Notes must be 2,000 characters or fewer.' };
  return { value: { type: data.type, name, email, phone, gstin, billingAddress, shippingAddress, notes, active: data.active !== false } };
}

function validateLedgerEntryData(data) {
  if (!data || typeof data !== 'object') return { error: 'Ledger entry details are required.' };
  if (!['debit', 'credit'].includes(data.direction)) return { error: 'Choose debit or credit.' };
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) return { error: 'Ledger amount must be greater than zero.' };
  const entryDate = typeof data.entryDate === 'string' ? data.entryDate : '';
  const date = new Date(`${entryDate}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== entryDate) {
    return { error: 'Ledger entry date must be a valid date.' };
  }
  const description = typeof data.description === 'string' ? data.description.trim() : '';
  const referenceType = typeof data.referenceType === 'string' ? data.referenceType.trim() : '';
  const referenceId = typeof data.referenceId === 'string' ? data.referenceId.trim() : '';
  if (description.length > 500 || referenceType.length > 40 || referenceId.length > 80) return { error: 'Ledger reference details are too long.' };
  return { value: { direction: data.direction, amount, entryDate: date, description, referenceType, referenceId } };
}

module.exports = { validatePartyData, validateLedgerEntryData };
