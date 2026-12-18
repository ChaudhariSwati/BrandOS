import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Input, Modal, Select, Table } from '../components/ui/Primitives';
import { approveWorkflow, createWorkflow, listWorkflows, runWorkflow, updateWorkflow } from '../api/workflows';

const triggerLabels = {
  'quotation.accepted': 'Quotation accepted',
  'invoice.overdue': 'Invoice overdue',
  'stock.low': 'Stock below reorder level',
};

const actionLabels = {
  create_invoice: 'Create draft invoice',
  reserve_stock: 'Reserve stock',
  create_po_draft: 'Create purchase-order draft',
  send_reminder: 'Send reminder',
};

const emptyRule = {
  name: '',
  enabled: true,
  trigger: { type: 'quotation.accepted', subjectId: '' },
  action: { type: 'create_invoice', requireApproval: true },
};

export default function Workflows() {
  const { showToast } = useAuth();
  const [rules, setRules] = useState([]);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [rule, setRule] = useState(emptyRule);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await listWorkflows();
      setRules(data.rules || []);
      setAudit(data.audit || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load workflows.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openRule = (item = null) => {
    setEditing(item);
    setRule(item ? {
      name: item.name,
      enabled: item.enabled !== false,
      trigger: { type: item.trigger?.type || 'quotation.accepted', subjectId: item.trigger?.subjectId || '' },
      action: { type: item.action?.type || 'create_invoice', requireApproval: item.action?.requireApproval !== false },
    } : emptyRule);
    setModalOpen(true);
  };

  const saveRule = async () => {
    setSaving(true);
    setError('');
    try {
      if (editing) await updateWorkflow(editing._id, rule);
      else await createWorkflow(rule);
      setModalOpen(false);
      showToast(editing ? 'Workflow updated.' : 'Workflow created.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save workflow.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = async (item) => {
    setError('');
    try {
      await updateWorkflow(item._id, {
        name: item.name,
        enabled: item.enabled === false,
        trigger: item.trigger,
        action: item.action,
      });
      showToast(item.enabled === false ? 'Workflow activated.' : 'Workflow paused.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update workflow.');
    }
  };

  const runRule = async (item) => {
    setError('');
    try {
      const { data } = await runWorkflow(item._id, item.trigger?.subjectId || '');
      showToast(data.pending ? 'Approval requested.' : 'Workflow executed.', data.pending ? 'warning' : 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not run workflow.');
    }
  };

  const approve = async (auditId) => {
    setError('');
    try {
      await approveWorkflow(auditId);
      showToast('Workflow approved.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not approve workflow.');
    }
  };

  return (
    <div>
      <header className="page-header">
        <div><p className="eyebrow">Operations</p><h1 className="page-title">Workflow Automation</h1></div>
        <Button onClick={() => openRule()}>＋ Add rule</Button>
      </header>
      {error && <div className="error" role="alert">{error}</div>}

      <section className="card">
        <div className="card-header"><h2 className="card-title">Rules</h2></div>
        {loading ? <p role="status">Loading workflows…</p> : rules.length === 0 ? (
          <EmptyState title="No rules yet" description="Create a rule for accepted quotations, overdue invoices, or low stock." action={<Button onClick={() => openRule()}>Add rule</Button>} />
        ) : (
          <div className="table-wrap"><Table><thead><tr><th>Rule</th><th>Trigger</th><th>Action</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {rules.map((item) => (
              <tr key={item._id}>
                <td><strong>{item.name}</strong></td>
                <td>{triggerLabels[item.trigger?.type] || item.trigger?.type}</td>
                <td>{actionLabels[item.action?.type] || item.action?.type}</td>
                <td><Badge tone={item.enabled !== false ? 'success' : 'neutral'}>{item.enabled !== false ? 'Active' : 'Paused'}</Badge></td>
                <td><div className="flex gap-8"><Button size="sm" onClick={() => runRule(item)} disabled={item.enabled === false}>Run</Button><Button size="sm" variant="secondary" onClick={() => toggleRule(item)}>{item.enabled === false ? 'Activate' : 'Pause'}</Button><Button size="sm" variant="secondary" onClick={() => openRule(item)}>Edit</Button></div></td>
              </tr>
            ))}
          </tbody></Table></div>
        )}
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="card-header"><h2 className="card-title">Audit log</h2></div>
        {audit.length === 0 ? <p>No workflow activity.</p> : (
          <div className="table-wrap"><Table><thead><tr><th>Time</th><th>Action</th><th>Result</th><th>Details</th><th /></tr></thead><tbody>
            {audit.map((entry) => (
              <tr key={entry._id}>
                <td>{new Date(entry.createdAt).toLocaleString()}</td>
                <td>{entry.action}</td>
                <td><Badge tone={entry.result === 'success' ? 'success' : entry.result === 'pending_approval' ? 'accent' : 'danger'}>{entry.result}</Badge></td>
                <td>{entry.message}</td>
                <td>{entry.result === 'pending_approval' && <Button size="sm" onClick={() => approve(entry._id)}>Approve</Button>}</td>
              </tr>
            ))}
          </tbody></Table></div>
        )}
      </section>

      {modalOpen && (
        <Modal title={editing ? 'Edit workflow' : 'Add workflow'} onClose={() => setModalOpen(false)}>
          <div className="form-group"><label className="form-label" htmlFor="workflow-name">Rule name</label><Input id="workflow-name" maxLength={160} value={rule.name} onChange={(event) => setRule({ ...rule, name: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="workflow-trigger">When</label><Select id="workflow-trigger" value={rule.trigger.type} onChange={(event) => setRule({ ...rule, trigger: { ...rule.trigger, type: event.target.value } })}><option value="quotation.accepted">Quotation accepted</option><option value="invoice.overdue">Invoice overdue</option><option value="stock.low">Stock below reorder level</option></Select></div>
          <div className="form-group"><label className="form-label" htmlFor="workflow-action">Then</label><Select id="workflow-action" value={rule.action.type} onChange={(event) => setRule({ ...rule, action: { ...rule.action, type: event.target.value } })}><option value="create_invoice">Create draft invoice</option><option value="reserve_stock">Reserve stock</option><option value="create_po_draft">Create purchase-order draft</option><option value="send_reminder">Send reminder</option></Select></div>
          <div className="form-group"><label className="form-label" htmlFor="workflow-subject">Subject ID (optional)</label><Input id="workflow-subject" maxLength={80} value={rule.trigger.subjectId} onChange={(event) => setRule({ ...rule, trigger: { ...rule.trigger, subjectId: event.target.value } })} /></div>
          <label className="toggle-row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={rule.action.requireApproval} onChange={(event) => setRule({ ...rule, action: { ...rule.action, requireApproval: event.target.checked } })} /> Require approval before execution</label>
          <label className="toggle-row" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}><input type="checkbox" checked={rule.enabled} onChange={(event) => setRule({ ...rule, enabled: event.target.checked })} /> Rule enabled</label>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button onClick={saveRule} disabled={saving}>{saving ? 'Saving…' : 'Save rule'}</Button></div>
        </Modal>
      )}
    </div>
  );
}
