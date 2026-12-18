function validateQuotationData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Quotation details are required.' };
  }

  const customerName = typeof data.customerName === 'string' ? data.customerName.trim() : '';
  const customerEmail = typeof data.customerEmail === 'string' ? data.customerEmail.trim() : '';
  const customerAddress = typeof data.customerAddress === 'string' ? data.customerAddress.trim() : '';
  const terms = typeof data.terms === 'string' ? data.terms.trim() : '';
  if (!customerName || customerName.length > 160) return { error: 'Customer name is required and must be 160 characters or fewer.' };
  if (customerEmail.length > 254 || (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))) {
    return { error: 'Enter a valid customer email address.' };
  }
  if (customerAddress.length > 1000) return { error: 'Customer address must be 1,000 characters or fewer.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.issueDate || '') || !isValidDate(data.issueDate)) {
    return { error: 'Quotation date must be a valid date.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.validUntil || '') || !isValidDate(data.validUntil)) {
    return { error: 'Validity date must be a valid date.' };
  }
  if (data.validUntil < data.issueDate) return { error: 'Validity date cannot be before the quotation date.' };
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
    const sku = typeof item?.sku === 'string' ? item.sku.trim().toUpperCase() : '';
    if (sku.length > 80) return { error: `Line item ${index + 1} SKU must be 80 characters or fewer.` };
    const quantity = Number(item?.quantity);
    const rate = Number(item?.rate);
    if (!description || description.length > 300) return { error: `Line item ${index + 1} needs a description of 300 characters or fewer.` };
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) return { error: `Line item ${index + 1} quantity must be greater than zero.` };
    if (!Number.isFinite(rate) || rate < 0 || rate > 1000000000) return { error: `Line item ${index + 1} rate must be zero or more.` };
    lineItems.push({ description, quantity, rate, ...(sku ? { sku } : {}) });
  }

  return {
    value: {
      customerName,
      customerEmail,
      customerAddress,
      issueDate: data.issueDate,
      validUntil: data.validUntil,
      discountPercent: Number(data.discountPercent),
      terms,
      lineItems,
      status: data.status === 'accepted' ? 'accepted' : 'draft',
    },
  };
}

function isValidDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function calculateQuotationTotals(quotation) {
  const subtotal = quotation.lineItems.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const discount = subtotal * (quotation.discountPercent / 100);
  return { subtotal, discount, total: subtotal - discount };
}

function quotationToInvoiceData(quotation) {
  return {
    gstin: '',
    hsnCodes: '',
    isGstEnabled: false,
    discountPercent: quotation.discountPercent,
    lineItems: quotation.lineItems.map((item) => ({ ...item })),
    customerName: quotation.customerName,
    customerEmail: quotation.customerEmail,
    customerAddress: quotation.customerAddress,
  };
}

module.exports = { validateQuotationData, calculateQuotationTotals, quotationToInvoiceData };
