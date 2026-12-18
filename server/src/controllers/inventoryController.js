const InventoryProduct = require('../models/InventoryProduct');
const Warehouse = require('../models/Warehouse');
const InventoryMovement = require('../models/InventoryMovement');
const demoStore = require('../utils/demoStore');
const { validateWarehouseData, validateProductData, validateMovementData } = require('../utils/inventory');

async function listInventory(req, res, next) {
  try {
    if (req.user?.isDemo) return res.json(demoStore.getDemoInventory(req.orgId));

    const [products, warehouses] = await Promise.all([
      InventoryProduct.find({ org: req.orgId }).sort('name').lean(),
      Warehouse.find({ org: req.orgId }).sort('name').lean(),
    ]);
    const balances = await InventoryMovement.aggregate([
      { $match: { org: req.orgId, warehouse: { $exists: true } } },
      { $sort: { createdAt: -1 } },
      { $group: {
        _id: { product: '$product', warehouse: '$warehouse' },
        balanceAfter: { $first: '$balanceAfter' },
      } },
    ]);
    const balanceMap = new Map();
    for (const row of balances) {
      const key = `${row._id.product}:${row._id.warehouse}`;
      balanceMap.set(key, row.balanceAfter);
    }
    res.json({
      warehouses,
      products: products.map((product) => {
        const stockByWarehouse = warehouses.map((warehouse) => ({
          warehouseId: String(warehouse._id),
          quantity: balanceMap.get(`${product._id}:${warehouse._id}`) || 0,
        }));
        const quantity = stockByWarehouse.reduce((sum, row) => sum + row.quantity, 0);
        return { ...product, quantity, stockByWarehouse, lowStock: quantity <= product.reorderLevel };
      }),
    });
  } catch (err) {
    next(err);
  }
}

async function createWarehouse(req, res, next) {
  try {
    const validated = validateWarehouseData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) return res.status(201).json(demoStore.createDemoWarehouse(validated.value));
    const warehouse = await Warehouse.create({ org: req.orgId, ...validated.value });
    res.status(201).json(warehouse);
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ message: 'A warehouse with this code already exists.' });
    next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const validated = validateProductData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) return res.status(201).json(demoStore.createDemoInventoryProduct(validated.value));
    const product = await InventoryProduct.create({ org: req.orgId, ...validated.value });
    res.status(201).json(product);
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ message: 'A product with this SKU already exists.' });
    next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const validated = validateProductData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) {
      const product = demoStore.updateDemoInventoryProduct(req.params.id, validated.value);
      if (!product) return res.status(404).json({ message: 'Product not found.' });
      return res.json(product);
    }
    const product = await InventoryProduct.findOneAndUpdate(
      { _id: req.params.id, org: req.orgId },
      { $set: validated.value },
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json(product);
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ message: 'A product with this SKU already exists.' });
    next(err);
  }
}

async function recordMovement(req, res, next) {
  try {
    const validated = validateMovementData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (!req.params.productId || !req.params.warehouseId) return res.status(400).json({ message: 'Product and warehouse are required.' });
    if (req.user?.isDemo) {
      const movement = demoStore.recordDemoInventoryMovement(req.params.productId, req.params.warehouseId, validated.value);
      if (movement.error) return res.status(movement.status || 400).json({ message: movement.error });
      return res.status(201).json(movement.value);
    }

    const [product, warehouse] = await Promise.all([
      InventoryProduct.findOne({ _id: req.params.productId, org: req.orgId }),
      Warehouse.findOne({ _id: req.params.warehouseId, org: req.orgId }),
    ]);
    if (!product || !warehouse) return res.status(404).json({ message: 'Product or warehouse not found.' });

    const previous = await InventoryMovement.findOne({
      org: req.orgId,
      product: product._id,
      warehouse: warehouse._id,
    }).sort('-createdAt');
    const previousBalance = previous?.balanceAfter || 0;
    const delta = validated.value.type === 'out'
      ? -validated.value.quantity
      : validated.value.quantity;
    const balanceAfter = validated.value.type === 'adjustment'
      ? validated.value.quantity
      : previousBalance + delta;
    if (balanceAfter < 0) return res.status(409).json({ message: 'Stock movement would make warehouse stock negative.' });

    const movement = await InventoryMovement.create({
      org: req.orgId,
      product: product._id,
      warehouse: warehouse._id,
      ...validated.value,
      balanceAfter,
      createdBy: req.user._id,
    });
    res.status(201).json(movement);
  } catch (err) {
    next(err);
  }
}

module.exports = { listInventory, createWarehouse, createProduct, updateProduct, recordMovement };
