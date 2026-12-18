const mongoose = require('mongoose');

const backgroundJobSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    type: {
      type: String,
      enum: ['pdf_generation', 'email_delivery', 'invoice_reminder'],
      required: true,
    },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'], default: 'pending', index: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    nextRunAt: { type: Date, default: Date.now, index: true },
    lockedUntil: { type: Date, default: null },
    error: { type: String, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

backgroundJobSchema.index({ status: 1, nextRunAt: 1, lockedUntil: 1 });

module.exports = mongoose.model('BackgroundJob', backgroundJobSchema);
