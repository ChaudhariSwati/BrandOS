const mongoose = require('mongoose');

const partySchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    type: { type: String, enum: ['customer', 'vendor', 'both'], required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15, default: '' },
    billingAddress: { type: String, trim: true, maxlength: 1000, default: '' },
    shippingAddress: { type: String, trim: true, maxlength: 1000, default: '' },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

partySchema.index({ org: 1, name: 1 });
partySchema.index({ org: 1, type: 1 });
partySchema.index({ org: 1, gstin: 1 });

module.exports = mongoose.model('Party', partySchema);
