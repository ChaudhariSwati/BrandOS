function cleanText(value, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text.length <= maxLength ? text : text.slice(0, maxLength);
}

function validateWarehouseData(data) {
  if (!data || typeof data !== 'object') return { error: 'Warehouse details are required.' };
  const name = cleanText(data.name, 160);
  const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
  const address = cleanText(data.address, 1000);
  if (!name) return { error: 'Warehouse name is required.' };
  if (!/^[A-Z0-9_-]{1,20}$/.test(code) || !code) return { error: 'Warehouse code must contain 1 to 20 letters, numbers, underscores or hyphens.' };
  return { value: { name, code, address, active: data.active !== false } };
}

function validateProductData(data) {
  if (!data || typeof data !== 'object') return { error: 'Product details are required.' };
  const name = cleanText(data.name, 160);
  const sku = typeof data.sku === 'string' ? data.sku.trim().toUpperCase() : '';
  const hsnCode = typeof data.hsnCode === 'string' ? data.hsnCode.trim() : '';
  const unit = cleanText(data.unit || 'pcs', 20);
  const reorderLevel = Number(data.reorderLevel);
  const costPrice = Number(data.costPrice);
  const salePrice = Number(data.salePrice);
  if (!name) return { error: 'Product name is required.' };
  if (!/^[A-Z0-9_-]{1,80}$/.test(sku) || !sku) return { error: 'SKU must contain 1 to 80 letters, numbers, underscores or hyphens.' };
  if (hsnCode && !/^\d{4,8}$/.test(hsnCode)) return { error: 'HSN code must contain 4 to 8 digits.' };
  if (!unit) return { error: 'Unit is required.' };
  if (!Number.isFinite(reorderLevel) || reorderLevel < 0 || reorderLevel > 1000000000) return { error: 'Reorder level must be zero or more.' };
  if (!Number.isFinite(costPrice) || costPrice < 0 || costPrice > 1000000000) return { error: 'Cost price must be zero or more.' };
  if (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > 1000000000) return { error: 'Sale price must be zero or more.' };
  return {
    value: { name, sku, hsnCode, unit, reorderLevel, costPrice, salePrice, active: data.active !== false },
  };
}

function validateMovementData(data) {
  if (!data || typeof data !== 'object') return { error: 'Stock movement details are required.' };
  if (!['in', 'out', 'adjustment'].includes(data.type)) return { error: 'Choose a valid stock movement type.' };
  const quantity = Number(data.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000) return { error: 'Quantity must be greater than zero.' };
  const reason = cleanText(data.reason, 300);
  const referenceType = cleanText(data.referenceType, 40);
  const referenceId = cleanText(data.referenceId, 80);
  return { value: { type: data.type, quantity, reason, referenceType, referenceId } };
}

module.exports = { validateWarehouseData, validateProductData, validateMovementData };
