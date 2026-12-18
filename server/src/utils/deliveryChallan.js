const CHALLAN_REASONS = new Set(['sale', 'sample', 'job_work', 'repair', 'stock_transfer', 'other']);
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;

function isValidDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateDeliveryChallanData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Delivery challan details are required.' };
  }

  const issueDate = typeof data.issueDate === 'string' ? data.issueDate : '';
  const challanNumber = typeof data.challanNumber === 'string' ? data.challanNumber.trim() : '';
  const senderName = typeof data.senderName === 'string' ? data.senderName.trim() : '';
  const senderAddress = typeof data.senderAddress === 'string' ? data.senderAddress.trim() : '';
  const recipientName = typeof data.recipientName === 'string' ? data.recipientName.trim() : '';
  const recipientAddress = typeof data.recipientAddress === 'string' ? data.recipientAddress.trim() : '';
  const recipientGstin = typeof data.recipientGstin === 'string' ? data.recipientGstin.trim().toUpperCase() : '';
  const referenceNumber = typeof data.referenceNumber === 'string' ? data.referenceNumber.trim() : '';
  const vehicleNumber = typeof data.vehicleNumber === 'string' ? data.vehicleNumber.trim().toUpperCase() : '';
  const transporterName = typeof data.transporterName === 'string' ? data.transporterName.trim() : '';
  const transportDocumentNumber = typeof data.transportDocumentNumber === 'string'
    ? data.transportDocumentNumber.trim()
    : '';
  const terms = typeof data.terms === 'string' ? data.terms.trim() : '';

  if (!isValidDate(issueDate)) return { error: 'Challan date must be a valid date.' };
  if (!challanNumber || challanNumber.length > 80) return { error: 'Challan number is required and must be 80 characters or fewer.' };
  if (!senderName || senderName.length > 160) return { error: 'Sender name is required and must be 160 characters or fewer.' };
  if (senderAddress.length > 1000) return { error: 'Sender address must be 1,000 characters or fewer.' };
  if (!recipientName || recipientName.length > 160) return { error: 'Recipient name is required and must be 160 characters or fewer.' };
  if (recipientAddress.length > 1000) return { error: 'Recipient address must be 1,000 characters or fewer.' };
  if (recipientGstin && !GSTIN_PATTERN.test(recipientGstin)) return { error: 'Enter a valid recipient GSTIN.' };
  if (referenceNumber.length > 80) return { error: 'Reference number must be 80 characters or fewer.' };
  if (vehicleNumber.length > 30) return { error: 'Vehicle number must be 30 characters or fewer.' };
  if (transporterName.length > 160) return { error: 'Transporter name must be 160 characters or fewer.' };
  if (transportDocumentNumber.length > 80) return { error: 'Transport document number must be 80 characters or fewer.' };
  if (terms.length > 2000) return { error: 'Notes must be 2,000 characters or fewer.' };
  if (!CHALLAN_REASONS.has(data.reason)) return { error: 'Choose a valid reason for movement.' };
  if (!Array.isArray(data.lineItems) || data.lineItems.length < 1 || data.lineItems.length > 100) {
    return { error: 'Add between 1 and 100 line items.' };
  }

  const lineItems = [];
  for (const [index, item] of data.lineItems.entries()) {
    const description = typeof item?.description === 'string' ? item.description.trim() : '';
    const quantity = Number(item?.quantity);
    const unit = typeof item?.unit === 'string' ? item.unit.trim() : '';
    const hsnCode = typeof item?.hsnCode === 'string' ? item.hsnCode.trim() : '';
    if (!description || description.length > 300) {
      return { error: `Line item ${index + 1} needs a description of 300 characters or fewer.` };
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) {
      return { error: `Line item ${index + 1} quantity must be greater than zero.` };
    }
    if (unit.length > 20) return { error: `Line item ${index + 1} unit must be 20 characters or fewer.` };
    if (hsnCode && !/^\d{4,8}$/.test(hsnCode)) return { error: `Line item ${index + 1} HSN code must contain 4 to 8 digits.` };
    lineItems.push({ description, quantity, unit, hsnCode });
  }

  return {
    value: {
      issueDate,
      challanNumber,
      senderName,
      senderAddress,
      recipientName,
      recipientAddress,
      recipientGstin,
      reason: data.reason,
      referenceNumber,
      vehicleNumber,
      transporterName,
      transportDocumentNumber,
      terms,
      lineItems,
    },
  };
}

module.exports = { validateDeliveryChallanData };
