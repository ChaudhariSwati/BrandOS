const mongoose = require('mongoose');

const creditNoteSequenceSchema = new mongoose.Schema(
  {
    org: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    year: {
      type: Number,
      required: true,
    },
    sequence: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

creditNoteSequenceSchema.index({ org: 1, year: 1 }, { unique: true });

module.exports = mongoose.model('CreditNoteSequence', creditNoteSequenceSchema);
