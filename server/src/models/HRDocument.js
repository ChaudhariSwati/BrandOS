const mongoose = require('mongoose');

const hrDocumentSchema = new mongoose.Schema(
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
      enum: ['offer', 'appointment', 'experience', 'nda', 'internship'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    fields: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    body: {
      type: String,
      required: true,
      maxlength: 12000,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

hrDocumentSchema.index({ org: 1, createdAt: -1 });

module.exports = mongoose.model('HRDocument', hrDocumentSchema);
