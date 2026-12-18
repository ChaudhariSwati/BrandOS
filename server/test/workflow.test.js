const test = require('node:test');
const assert = require('node:assert/strict');
const { validateWorkflowRule } = require('../src/utils/workflow');
const demoStore = require('../src/utils/demoStore');

const validRule = () => ({
  name: 'Accepted quote creates invoice',
  enabled: true,
  trigger: { type: 'quotation.accepted', subjectId: 'quote-1' },
  action: { type: 'create_invoice', requireApproval: true },
});

test('validates workflow trigger and action combinations', () => {
  assert.equal(validateWorkflowRule(validRule()).error, undefined);
  assert.match(validateWorkflowRule({ ...validRule(), trigger: { type: 'unknown' } }).error, /trigger/);
  assert.match(validateWorkflowRule({ ...validRule(), action: { type: 'unknown' } }).error, /action/);
});

test('demo workflow run can require approval and record audit', () => {
  const rule = demoStore.createDemoWorkflow(validateWorkflowRule(validRule()).value);
  const run = demoStore.runDemoWorkflow(rule._id, 'quote-1');
  assert.equal(run.pending, true);
  assert.equal(run.auditId, run.auditId);
  assert.equal(demoStore.getDemoWorkflows().audit.some((entry) => entry._id === run.auditId && entry.result === 'pending_approval'), true);
  const approval = demoStore.approveDemoWorkflow(run.auditId);
  assert.equal(approval.approved, true);
  assert.equal(approval.audit.result, 'success');
  assert.equal(approval.audit.action, 'workflow.approved');
});

test('paused workflow cannot be run', () => {
  const paused = demoStore.createDemoWorkflow({
    ...validateWorkflowRule(validRule()).value,
    enabled: false,
    status: 'paused',
  });
  assert.match(demoStore.runDemoWorkflow(paused._id, 'quote-1').error, /paused/);
});
