const mongoose = require('mongoose');

const exportEventSchema = new mongoose.Schema(
  {
    org: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    asset: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    type: {
      type: String,
      enum: ['card', 'letterhead', 'invoice'],
      required: true,
    },
  },
  { timestamps: true }
);

exportEventSchema.index({ org: 1, createdAt: -1 });

module.exports = mongoose.model('ExportEvent', exportEventSchema);
