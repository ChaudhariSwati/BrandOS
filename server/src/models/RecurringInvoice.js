const mongoose = require('mongoose');

const recurringInvoiceSchema = new mongoose.Schema(
  {
    org: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    sourceInvoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
      required: true,
    },
    frequency: {
      type: String,
      enum: ['monthly', 'yearly'],
      required: true,
    },
    nextRunAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      default: null,
    },
    anchorDay: {
      type: Number,
      required: true,
    },
    anchorMonth: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'processing', 'completed'],
      default: 'active',
    },
    claimToken: String,
    leaseUntil: Date,
    lastRunAt: Date,
  },
  { timestamps: true }
);

recurringInvoiceSchema.index({ org: 1, sourceInvoice: 1 }, { unique: true });
recurringInvoiceSchema.index({ status: 1, nextRunAt: 1, leaseUntil: 1 });

module.exports = mongoose.model('RecurringInvoice', recurringInvoiceSchema);
