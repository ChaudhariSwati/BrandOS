const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateWarehouseData,
  validateProductData,
  validateMovementData,
} = require('../src/utils/inventory');
const demoStore = require('../src/utils/demoStore');

test('validates warehouses and inventory products', () => {
  const warehouse = validateWarehouseData({ name: 'Main Warehouse', code: 'main-1', address: 'Mumbai' });
  assert.equal(warehouse.error, undefined);
  assert.equal(warehouse.value.code, 'MAIN-1');

  const product = validateProductData({
    name: 'Packing Boxes',
    sku: 'box-001',
    hsnCode: '4819',
    unit: 'pcs',
    reorderLevel: 20,
    costPrice: 8,
    salePrice: 12,
  });
  assert.equal(product.error, undefined);
  assert.equal(product.value.sku, 'BOX-001');
  assert.match(validateProductData({ name: 'Bad', sku: 'bad sku', hsnCode: '', unit: 'pcs' }).error, /SKU/);
});

test('validates stock movements and rejects non-positive quantities', () => {
  assert.equal(validateMovementData({ type: 'in', quantity: 5 }).error, undefined);
  assert.match(validateMovementData({ type: 'out', quantity: 0 }).error, /greater than zero/);
  assert.match(validateMovementData({ type: 'transfer', quantity: 5 }).error, /valid stock movement/);
});

test('demo stock movements update balances and prevent negative stock', () => {
  const productId = '507f1f77bcf86cd799439019';
  const warehouseId = '507f1f77bcf86cd799439018';

  const stockIn = demoStore.recordDemoInventoryMovement(productId, warehouseId, {
    type: 'in',
    quantity: 10,
    reason: 'Purchase receipt',
  });
  assert.equal(stockIn.value.balanceAfter, 60);

  const stockOut = demoStore.recordDemoInventoryMovement(productId, warehouseId, {
    type: 'out',
    quantity: 100,
    reason: 'Dispatch',
  });
  assert.equal(stockOut.status, 409);
  assert.match(stockOut.error, /negative/);
});
