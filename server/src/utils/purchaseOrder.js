function isValidDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validatePurchaseOrderData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Purchase order details are required.' };
  }

  const poNumber = typeof data.poNumber === 'string' ? data.poNumber.trim() : '';
  const vendorName = typeof data.vendorName === 'string' ? data.vendorName.trim() : '';
  const vendorEmail = typeof data.vendorEmail === 'string' ? data.vendorEmail.trim() : '';
  const vendorAddress = typeof data.vendorAddress === 'string' ? data.vendorAddress.trim() : '';
  const shipTo = typeof data.shipTo === 'string' ? data.shipTo.trim() : '';
  const terms = typeof data.terms === 'string' ? data.terms.trim() : '';
  const status = ['draft', 'issued', 'confirmed', 'cancelled'].includes(data.status) ? data.status : 'draft';

  if (!poNumber || poNumber.length > 80) return { error: 'Purchase order number is required and must be 80 characters or fewer.' };
  if (!vendorName || vendorName.length > 160) return { error: 'Vendor name is required and must be 160 characters or fewer.' };
  if (vendorEmail.length > 254 || (vendorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendorEmail))) {
    return { error: 'Enter a valid vendor email address.' };
  }
  if (vendorAddress.length > 1000) return { error: 'Vendor address must be 1,000 characters or fewer.' };
  if (shipTo.length > 1000) return { error: 'Ship-to address must be 1,000 characters or fewer.' };
  if (!isValidDate(data.issueDate)) return { error: 'Purchase order date must be a valid date.' };
  if (data.expectedDate && (!isValidDate(data.expectedDate) || data.expectedDate < data.issueDate)) {
    return { error: 'Expected date must be valid and cannot be before the purchase order date.' };
  }
  if (!Number.isFinite(Number(data.discountPercent)) || Number(data.discountPercent) < 0 || Number(data.discountPercent) > 100) {
    return { error: 'Discount must be between 0 and 100 percent.' };
  }
  if (terms.length > 5000) return { error: 'Terms must be 5,000 characters or fewer.' };
  if (!Array.isArray(data.lineItems) || data.lineItems.length < 1 || data.lineItems.length > 100) {
    return { error: 'Add between 1 and 100 line items.' };
  }

  const lineItems = [];
  for (const [index, item] of data.lineItems.entries()) {
    const description = typeof item?.description === 'string' ? item.description.trim() : '';
    const hsnCode = typeof item?.hsnCode === 'string' ? item.hsnCode.trim() : '';
    const unit = typeof item?.unit === 'string' ? item.unit.trim() : '';
    const quantity = Number(item?.quantity);
    const rate = Number(item?.rate);
    if (!description || description.length > 300) return { error: `Line item ${index + 1} needs a description of 300 characters or fewer.` };
    if (hsnCode && !/^\d{4,8}$/.test(hsnCode)) return { error: `Line item ${index + 1} HSN code must contain 4 to 8 digits.` };
    if (unit.length > 20) return { error: `Line item ${index + 1} unit must be 20 characters or fewer.` };
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) return { error: `Line item ${index + 1} quantity must be greater than zero.` };
    if (!Number.isFinite(rate) || rate < 0 || rate > 1000000000) return { error: `Line item ${index + 1} rate must be zero or more.` };
    lineItems.push({ description, hsnCode, unit, quantity, rate });
  }

  return {
    value: {
      poNumber,
      vendorName,
      vendorEmail,
      vendorAddress,
      shipTo,
      issueDate: data.issueDate,
      expectedDate: data.expectedDate || '',
      discountPercent: Number(data.discountPercent),
      terms,
      status,
      lineItems,
    },
  };
}

function calculatePurchaseOrderTotals(po) {
  const subtotal = roundMoney(po.lineItems.reduce((sum, item) => sum + item.quantity * item.rate, 0));
  const discount = roundMoney(subtotal * Number(po.discountPercent || 0) / 100);
  return { subtotal, discount, total: roundMoney(subtotal - discount) };
}

module.exports = { validatePurchaseOrderData, calculatePurchaseOrderTotals };
