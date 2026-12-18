const mongoose = require('mongoose');

const inventoryMovementSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryProduct', required: true, index: true },
    warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    type: { type: String, enum: ['in', 'out', 'adjustment'], required: true },
    quantity: { type: Number, required: true },
    reason: { type: String, trim: true, maxlength: 300, default: '' },
    referenceType: { type: String, trim: true, maxlength: 40, default: '' },
    referenceId: { type: String, trim: true, maxlength: 80, default: '' },
    balanceAfter: { type: Number, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

inventoryMovementSchema.index({ org: 1, createdAt: -1 });
inventoryMovementSchema.index({ org: 1, product: 1, warehouse: 1, createdAt: -1 });

module.exports = mongoose.model('InventoryMovement', inventoryMovementSchema);
