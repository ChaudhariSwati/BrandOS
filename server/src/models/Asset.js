const mongoose = require('mongoose');

const assetSchema = new mongoose.Schema(
  {
    org: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    brandKit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BrandKit',
      required: true,
    },
    type: {
      type: String,
      enum: ['card', 'letterhead', 'invoice', 'credit-note', 'quotation', 'sales-order', 'delivery-challan', 'purchase-order'],
      required: true,
    },
    name: {
      type: String,
      default: function () {
        return `Untitled ${this.type}`;
      },
    },
    // Fabric.js canvas JSON (objects, positions, text, etc.)
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    exportUrl: {
      type: String,
      default: '',
    },
    recurrenceKey: {
      type: String,
      select: false,
    },
    creditNoteSource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

assetSchema.index(
  { org: 1, recurrenceKey: 1 },
  { unique: true, partialFilterExpression: { recurrenceKey: { $type: 'string' } } }
);
assetSchema.index(
  { org: 1, creditNoteSource: 1 },
  { unique: true, partialFilterExpression: { creditNoteSource: { $type: 'objectId' } } }
);

module.exports = mongoose.model('Asset', assetSchema);
