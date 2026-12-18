const GST_STATE_CODES = new Set([
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12',
  '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24',
  '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36',
  '37', '38', '97',
]);
const GST_RATES = new Set([0, 0.25, 1.5, 3, 5, 12, 18, 40]);
const GSTIN_PATTERN = /^(\d{2})[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const { validateUpiId } = require('./upi');

function validateSellerTaxProfile(data) {
  const stateCode = typeof data.stateCode === 'string' ? data.stateCode : '';
  const gstin = typeof data.gstin === 'string' ? data.gstin.trim().toUpperCase() : '';
  if (stateCode && !GST_STATE_CODES.has(stateCode)) return { error: 'Choose a valid Indian state for the organization.' };
  if (gstin) {
    const match = gstin.match(GSTIN_PATTERN);
    if (!match) return { error: 'Enter a valid GSTIN.' };
    if (!stateCode || match[1] !== stateCode) return { error: 'GSTIN state code must match the organization state.' };
  }
  return { value: { stateCode, gstin } };
}

function validateInvoiceTaxData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'Invoice details are required.' };
  const isGstEnabled = data.isGstEnabled !== false;
  const gstRate = Number(data.gstRate === undefined ? 18 : data.gstRate);
  if (!GST_RATES.has(gstRate)) return { error: 'GST rate must be 0%, 5%, 12%, 18%, or 28%.' };

  const supplierStateCode = typeof data.supplierStateCode === 'string' ? data.supplierStateCode : '';
  const placeOfSupplyCode = typeof data.placeOfSupplyCode === 'string' ? data.placeOfSupplyCode : '';
  const supplierGstin = typeof (data.supplierGstin || data.gstin) === 'string'
    ? String(data.supplierGstin || data.gstin).trim().toUpperCase()
    : '';
  const upi = validateUpiId(data.sellerUpiId);
  if (upi.error) return { error: upi.error };

  if (isGstEnabled) {
    if (!GST_STATE_CODES.has(supplierStateCode) || !GST_STATE_CODES.has(placeOfSupplyCode)) {
      return { error: 'Set the supplier state in Organization settings and choose the place of supply.' };
    }
    const sellerProfile = validateSellerTaxProfile({ stateCode: supplierStateCode, gstin: supplierGstin });
    if (sellerProfile.error) return { error: sellerProfile.error };
    if (!supplierGstin) return { error: 'Add the organization GSTIN in Organization settings before enabling GST.' };
  }

  return {
    value: {
      ...data,
      isGstEnabled,
      gstRate,
      supplierStateCode,
      placeOfSupplyCode,
      supplierGstin,
      sellerUpiId: upi.value,
    },
  };
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateInvoiceTotals(invoiceData = {}) {
  const lineItems = Array.isArray(invoiceData.lineItems) ? invoiceData.lineItems : [];
  const subtotal = roundMoney(lineItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0),
    0,
  ));
  const discountPercent = Number(invoiceData.discountPercent) || 0;
  const discount = roundMoney(subtotal * discountPercent / 100);
  const taxableSubtotal = roundMoney(subtotal - discount);
  const isGstEnabled = invoiceData.isGstEnabled !== false;
  const gstRate = GST_RATES.has(Number(invoiceData.gstRate)) ? Number(invoiceData.gstRate) : 18;

  if (!isGstEnabled) {
    return { subtotal, discount, taxableSubtotal, cgst: 0, sgst: 0, igst: 0, gstRate, taxType: 'none', total: taxableSubtotal };
  }

  const supplierStateCode = invoiceData.supplierStateCode;
  const placeOfSupplyCode = invoiceData.placeOfSupplyCode;
  const hasStateCodes = GST_STATE_CODES.has(supplierStateCode) && GST_STATE_CODES.has(placeOfSupplyCode);
  const taxType = hasStateCodes && supplierStateCode !== placeOfSupplyCode ? 'igst' : 'cgst-sgst';
  const totalTax = roundMoney(taxableSubtotal * gstRate / 100);
  const cgst = taxType === 'cgst-sgst' ? roundMoney(totalTax / 2) : 0;
  const sgst = taxType === 'cgst-sgst' ? roundMoney(totalTax - cgst) : 0;
  const igst = taxType === 'igst' ? totalTax : 0;

  return {
    subtotal,
    discount,
    taxableSubtotal,
    cgst,
    sgst,
    igst,
    gstRate,
    taxType,
    total: roundMoney(taxableSubtotal + cgst + sgst + igst),
  };
}

module.exports = {
  GST_RATES,
  GST_STATE_CODES,
  validateSellerTaxProfile,
  validateInvoiceTaxData,
  calculateInvoiceTotals,
};
