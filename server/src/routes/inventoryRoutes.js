const express = require('express');
const router = express.Router();
const { protect, requireWriteRole } = require('../middleware/authMiddleware');
const {
  listInventory,
  createWarehouse,
  createProduct,
  updateProduct,
  recordMovement,
} = require('../controllers/inventoryController');

router.use(protect);
router.get('/', listInventory);
router.post('/warehouses', requireWriteRole, createWarehouse);
router.post('/products', requireWriteRole, createProduct);
router.put('/products/:id', requireWriteRole, updateProduct);
router.post('/products/:productId/warehouses/:warehouseId/movements', requireWriteRole, recordMovement);

module.exports = router;
