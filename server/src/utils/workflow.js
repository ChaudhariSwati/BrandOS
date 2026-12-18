const TRIGGERS = new Set(['quotation.accepted', 'invoice.overdue', 'stock.low']);
const ACTIONS = new Set(['create_invoice', 'reserve_stock', 'create_po_draft', 'send_reminder']);

function validateWorkflowRule(data) {
  if (!data || typeof data !== 'object') return { error: 'Workflow rule details are required.' };
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const triggerType = data.trigger?.type;
  const actionType = data.action?.type;
  if (!name || name.length > 160) return { error: 'Rule name is required and must be 160 characters or fewer.' };
  if (!TRIGGERS.has(triggerType)) return { error: 'Choose a valid trigger.' };
  if (!ACTIONS.has(actionType)) return { error: 'Choose a valid action.' };
  const subjectId = typeof data.trigger?.subjectId === 'string' ? data.trigger.subjectId.trim() : '';
  if (subjectId.length > 80) return { error: 'Trigger subject ID must be 80 characters or fewer.' };
  return {
    value: {
      name,
      enabled: data.enabled !== false,
      status: data.enabled === false ? 'paused' : 'active',
      trigger: { type: triggerType, subjectId },
      action: {
        type: actionType,
        requireApproval: data.action?.requireApproval !== false,
      },
    },
  };
}

module.exports = { validateWorkflowRule, TRIGGERS, ACTIONS };
