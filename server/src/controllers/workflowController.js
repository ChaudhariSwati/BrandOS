const WorkflowRule = require('../models/WorkflowRule');
const AuditLog = require('../models/AuditLog');
const demoStore = require('../utils/demoStore');
const { validateWorkflowRule } = require('../utils/workflow');

async function listWorkflows(req, res, next) {
  try {
    if (req.user?.isDemo) {
      const state = demoStore.getDemoWorkflows();
      return res.json(state);
    }
    const [rules, audit] = await Promise.all([
      WorkflowRule.find({ org: req.orgId }).sort('-updatedAt').lean(),
      AuditLog.find({ org: req.orgId }).sort('-createdAt').limit(100).lean(),
    ]);
    res.json({ rules, audit });
  } catch (err) {
    next(err);
  }
}

async function createWorkflow(req, res, next) {
  try {
    const validated = validateWorkflowRule(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) {
      const rule = demoStore.createDemoWorkflow(validated.value);
      return res.status(201).json(rule);
    }
    const rule = await WorkflowRule.create({
      org: req.orgId,
      ...validated.value,
      createdBy: req.user._id,
    });
    await AuditLog.create({
      org: req.orgId,
      rule: rule._id,
      actor: req.user._id,
      action: 'workflow.created',
      subjectType: 'workflow',
      subjectId: String(rule._id),
      result: 'success',
      message: `Created workflow rule "${rule.name}".`,
    });
    res.status(201).json(rule);
  } catch (err) {
    next(err);
  }
}

async function updateWorkflow(req, res, next) {
  try {
    const validated = validateWorkflowRule(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) {
      const rule = demoStore.updateDemoWorkflow(req.params.id, validated.value);
      if (!rule) return res.status(404).json({ message: 'Workflow rule not found.' });
      return res.json(rule);
    }
    const rule = await WorkflowRule.findOneAndUpdate(
      { _id: req.params.id, org: req.orgId },
      { $set: validated.value },
      { new: true, runValidators: true }
    );
    if (!rule) return res.status(404).json({ message: 'Workflow rule not found.' });
    await AuditLog.create({
      org: req.orgId,
      rule: rule._id,
      actor: req.user._id,
      action: 'workflow.updated',
      subjectType: 'workflow',
      subjectId: String(rule._id),
      result: 'success',
      message: `Updated workflow rule "${rule.name}".`,
    });
    res.json(rule);
  } catch (err) {
    next(err);
  }
}

async function runWorkflow(req, res, next) {
  try {
    if (req.user?.isDemo) {
      const result = demoStore.runDemoWorkflow(req.params.id, req.body?.subjectId);
      if (result.error) return res.status(result.status || 400).json({ message: result.error });
      return res.status(result.pending ? 202 : 200).json(result);
    }
    const rule = await WorkflowRule.findOne({ _id: req.params.id, org: req.orgId });
    if (!rule) return res.status(404).json({ message: 'Workflow rule not found.' });
    if (!rule.enabled || rule.status !== 'active') return res.status(409).json({ message: 'Workflow rule is paused.' });

    const pending = rule.action.requireApproval;
    const subjectId = typeof req.body?.subjectId === 'string' ? req.body.subjectId.trim() : '';
    const message = pending
      ? `Approval required for ${rule.action.type} from ${rule.trigger.type}.`
      : `Executed ${rule.action.type} from ${rule.trigger.type}.`;
    const audit = await AuditLog.create({
      org: req.orgId,
      rule: rule._id,
      actor: req.user._id,
      action: pending ? 'workflow.approval_requested' : 'workflow.executed',
      subjectType: rule.trigger.type,
      subjectId,
      result: pending ? 'pending_approval' : 'success',
      message,
    });
    res.status(pending ? 202 : 200).json({
      pending,
      ruleId: String(rule._id),
      auditId: String(audit._id),
      message,
    });
  } catch (err) {
    next(err);
  }
}

async function approveWorkflow(req, res, next) {
  try {
    if (req.user?.isDemo) {
      const result = demoStore.approveDemoWorkflow(req.params.id);
      if (result.error) return res.status(result.status || 400).json({ message: result.error });
      return res.json(result);
    }
    const audit = await AuditLog.findOneAndUpdate(
      { _id: req.params.id, org: req.orgId, result: 'pending_approval' },
      { $set: { result: 'success', action: 'workflow.approved', message: 'Pending workflow action approved and executed.' } },
      { new: true }
    );
    if (!audit) return res.status(404).json({ message: 'Pending workflow approval not found.' });
    res.json({ approved: true, audit });
  } catch (err) {
    next(err);
  }
}

module.exports = { listWorkflows, createWorkflow, updateWorkflow, runWorkflow, approveWorkflow };
