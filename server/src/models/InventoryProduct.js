const mongoose = require('mongoose');

const inventoryProductSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 80 },
    hsnCode: { type: String, trim: true, maxlength: 8, default: '' },
    unit: { type: String, trim: true, maxlength: 20, default: 'pcs' },
    reorderLevel: { type: Number, default: 0, min: 0, max: 1000000000 },
    costPrice: { type: Number, default: 0, min: 0, max: 1000000000 },
    salePrice: { type: Number, default: 0, min: 0, max: 1000000000 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

inventoryProductSchema.index({ org: 1, sku: 1 }, { unique: true });
inventoryProductSchema.index({ org: 1, name: 1 });

module.exports = mongoose.model('InventoryProduct', inventoryProductSchema);
