const mongoose = require('mongoose');

const workflowRuleSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    enabled: { type: Boolean, default: true },
    trigger: {
      type: { type: String, enum: ['quotation.accepted', 'invoice.overdue', 'stock.low'], required: true },
      subjectId: { type: String, default: '' },
    },
    action: {
      type: { type: String, enum: ['create_invoice', 'reserve_stock', 'create_po_draft', 'send_reminder'], required: true },
      requireApproval: { type: Boolean, default: true },
    },
    status: { type: String, enum: ['active', 'paused'], default: 'active' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

workflowRuleSchema.index({ org: 1, status: 1 });

module.exports = mongoose.model('WorkflowRule', workflowRuleSchema);
