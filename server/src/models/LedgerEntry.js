const mongoose = require('mongoose');

const ledgerEntrySchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
    direction: { type: String, enum: ['debit', 'credit'], required: true },
    amount: { type: Number, required: true, min: 0 },
    entryDate: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    referenceType: { type: String, trim: true, maxlength: 40, default: '' },
    referenceId: { type: String, trim: true, maxlength: 80, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

ledgerEntrySchema.index({ org: 1, party: 1, entryDate: -1 });

module.exports = mongoose.model('LedgerEntry', ledgerEntrySchema);
