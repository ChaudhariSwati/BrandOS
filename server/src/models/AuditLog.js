const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    rule: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkflowRule', default: null },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, maxlength: 80 },
    subjectType: { type: String, maxlength: 40, default: '' },
    subjectId: { type: String, maxlength: 80, default: '' },
    result: { type: String, enum: ['success', 'pending_approval', 'rejected', 'failed'], required: true },
    message: { type: String, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

auditLogSchema.index({ org: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
