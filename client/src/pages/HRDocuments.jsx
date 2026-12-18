import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listBrandKits } from '../api/brandkits';
import { getCurrentOrg } from '../api/orgs';
import {
  createHRDocument,
  deleteHRDocument,
  exportHRDocument,
  listHRDocuments,
  listHRDocumentTemplates,
  updateHRDocument,
} from '../api/hrDocuments';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Input, Modal, Select, Skeleton } from '../components/ui/Primitives';

function documentDefaults(template, organizationName) {
  const fields = {};
  template.fields.forEach((field) => {
    if (field.key === 'company_name') fields[field.key] = organizationName || '';
    else if (field.key === 'issue_date') fields[field.key] = new Date().toISOString().slice(0, 10);
    else if (field.type === 'select') fields[field.key] = field.options?.[0] || '';
    else fields[field.key] = '';
  });
  return { title: '', body: template.body, fields };
}

async function errorMessage(error) {
  const responseData = error.response?.data;
  if (responseData instanceof Blob) {
    try {
      const payload = JSON.parse(await responseData.text());
      if (payload.message) return payload.message;
    } catch {
      return error.message || 'The document request failed.';
    }
  }
  return responseData?.message || error.message || 'The document request failed.';
}

export default function HRDocuments() {
  const { showToast } = useAuth();
  const [templates, setTemplates] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [brandKits, setBrandKits] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [type, setType] = useState('offer');
  const [brandKit, setBrandKit] = useState('');
  const [form, setForm] = useState({ title: '', body: '', fields: {} });
  const [editingId, setEditingId] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportingId, setExportingId] = useState(null);
  const [error, setError] = useState('');

  const currentTemplate = useMemo(() => templates.find((item) => item.type === type), [templates, type]);

  const refreshDocuments = useCallback(async () => {
    const { data } = await listHRDocuments();
    setDocuments(data);
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [templateResponse, documentsResponse, kitsResponse, orgResponse] = await Promise.all([
        listHRDocumentTemplates(),
        listHRDocuments(),
        listBrandKits(),
        getCurrentOrg(),
      ]);
      const loadedTemplates = templateResponse.data;
      const loadedKits = kitsResponse.data;
      const org = orgResponse.data;
      setTemplates(loadedTemplates);
      setDocuments(documentsResponse.data);
      setBrandKits(loadedKits);
      setOrganization(org);
      const activeId = org.activeBrandKit?._id || loadedKits[0]?._id || '';
      setBrandKit(activeId);
      const initialTemplate = loadedTemplates.find((item) => item.type === 'offer') || loadedTemplates[0];
      if (initialTemplate) setForm(documentDefaults(initialTemplate, org.name));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'HR documents could not be loaded. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const startNew = (nextType = type) => {
    const nextTemplate = templates.find((item) => item.type === nextType);
    if (!nextTemplate) return;
    setType(nextType);
    setEditingId(null);
    setError('');
    setForm(documentDefaults(nextTemplate, organization?.name));
  };

  const handleTypeChange = (nextType) => startNew(nextType);

  const handleFieldChange = (key, value) => {
    setForm((current) => ({ ...current, fields: { ...current.fields, [key]: value } }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!currentTemplate || !brandKit) {
      setError('Create or select a brand kit before saving an HR document.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = { type, brandKit, title: form.title, body: form.body, fields: form.fields };
      const response = editingId
        ? await updateHRDocument(editingId, payload)
        : await createHRDocument(payload);
      setEditingId(response.data._id);
      setForm((current) => ({ ...current, title: response.data.title }));
      await refreshDocuments();
      showToast(editingId ? 'HR document saved.' : 'HR document saved as a draft.', 'success');
    } catch (requestError) {
      setError(await errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (document) => {
    setEditingId(document._id);
    setType(document.type);
    setBrandKit(document.brandKit?._id || document.brandKit);
    setForm({ title: document.title, body: document.body, fields: { ...document.fields } });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExport = async (document) => {
    setExportingId(document._id);
    setError('');
    try {
      const { data } = await exportHRDocument(document._id);
      const url = window.URL.createObjectURL(data);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `${document.title.replace(/[^a-z0-9 _-]/gi, '').trim() || 'hr-document'}.pdf`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      showToast('Branded PDF downloaded.', 'success');
    } catch (requestError) {
      setError(await errorMessage(requestError));
    } finally {
      setExportingId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirming) return;
    try {
      await deleteHRDocument(confirming._id);
      setConfirming(null);
      if (editingId === confirming._id) startNew();
      await refreshDocuments();
      showToast('HR document deleted.', 'success');
    } catch (requestError) {
      setError(await errorMessage(requestError));
      setConfirming(null);
    }
  };

  if (loading) {
    return (
      <div className="hr-document-layout" aria-label="Loading HR documents">
        <div className="card"><Skeleton height={26} width="45%" /><Skeleton height={42} /><Skeleton height={180} /></div>
        <div className="card"><Skeleton height={26} width="55%" /><Skeleton height={90} /><Skeleton height={90} /></div>
      </div>
    );
  }

  return (
    <div className="hr-documents-page">
      <header className="page-header hr-documents-heading">
        <div>
          <p className="eyebrow">People operations</p>
          <h1 className="page-title">HR documents</h1>
          <p className="hr-documents-subtitle">Create editable, brand-matched employee documents and export them as PDFs.</p>
        </div>
        <Badge tone="neutral">{documents.length} saved</Badge>
      </header>

      {error && <div className="error hr-document-error" role="alert">{error}</div>}

      {!brandKits.length ? (
        <EmptyState
          title="Set up your brand kit first"
          description="HR documents inherit your brand colors, logo, and letterhead."
          action={<Link className="btn btn-primary" to="/brandkits/new">Create a brand kit</Link>}
        />
      ) : (
        <div className="hr-document-layout">
          <section className="card hr-document-editor" aria-labelledby="hr-editor-title">
            <div className="card-header">
              <div>
                <p className="eyebrow">{editingId ? 'Continue editing' : 'Start with a template'}</p>
                <h2 className="card-title" id="hr-editor-title">{editingId ? 'Edit document draft' : 'New HR document'}</h2>
              </div>
              {editingId && <Button size="sm" onClick={() => startNew()}>New document</Button>}
            </div>

            <form onSubmit={handleSave}>
              <div className="hr-document-form-grid">
                <Select label="Document template" value={type} onChange={(event) => handleTypeChange(event.target.value)} disabled={Boolean(editingId)}>
                  {templates.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
                </Select>
                <Select label="Brand kit" value={brandKit} onChange={(event) => setBrandKit(event.target.value)} required>
                  {brandKits.map((kit) => <option key={kit._id} value={kit._id}>{kit.name}</option>)}
                </Select>
                <Input
                  label="Document name (optional)"
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  maxLength={120}
                  placeholder="Generated from the employee name"
                />
                {currentTemplate?.fields.map((field) => (
                  field.type === 'select' ? (
                    <Select
                      key={field.key}
                      label={field.label}
                      value={form.fields[field.key] || ''}
                      onChange={(event) => handleFieldChange(field.key, event.target.value)}
                      required={field.required}
                    >
                      {!field.required && <option value="">Select…</option>}
                      {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                    </Select>
                  ) : (
                    <Input
                      key={field.key}
                      label={field.label}
                      type={field.type === 'currency' ? 'number' : field.type}
                      min={field.type === 'currency' ? '1' : undefined}
                      step={field.type === 'currency' ? '1' : undefined}
                      value={form.fields[field.key] ?? ''}
                      onChange={(event) => handleFieldChange(field.key, event.target.value)}
                      required={field.required}
                      maxLength={field.type === 'text' ? 300 : undefined}
                    />
                  )
                ))}
              </div>

              <div className="form-group hr-document-body-field">
                <label className="form-label" htmlFor="hr-document-body">Editable document text</label>
                <textarea
                  id="hr-document-body"
                  className="form-input hr-document-body"
                  value={form.body}
                  onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
                  maxLength={12000}
                  required
                />
                <p className="hr-document-help">Personalise the wording. Variables such as {'{{employee_name}}'} are filled from the fields above. Review legal templates before use.</p>
              </div>

              {currentTemplate?.type === 'nda' && (
                <p className="hr-legal-note" role="note">The NDA template is a general starting point, not legal advice. Have qualified counsel review it before signing.</p>
              )}

              <div className="hr-document-actions">
                <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save draft'}</Button>
                {editingId && <Button type="button" onClick={() => handleExport({ _id: editingId, title: form.title || 'HR document' })} disabled={Boolean(exportingId)}>Export PDF</Button>}
                <Button type="button" onClick={() => startNew()} disabled={saving}>Clear</Button>
              </div>
            </form>
          </section>

          <section className="card hr-saved-documents" aria-labelledby="hr-saved-title">
            <div className="card-header">
              <div>
                <p className="eyebrow">Your organisation</p>
                <h2 className="card-title" id="hr-saved-title">Saved documents</h2>
              </div>
              <Badge>{documents.length}</Badge>
            </div>
            {documents.length ? (
              <ul className="hr-document-list">
                {documents.map((document) => {
                  const template = templates.find((item) => item.type === document.type);
                  return (
                    <li key={document._id} className="hr-document-list-item">
                      <div className="hr-document-list-copy">
                        <strong>{document.title}</strong>
                        <span>{template?.label || document.type} · {document.fields.employee_name}</span>
                        <time dateTime={document.updatedAt}>{new Date(document.updatedAt).toLocaleDateString()}</time>
                      </div>
                      <div className="hr-document-list-actions">
                        <Button size="sm" onClick={() => handleEdit(document)}>Edit</Button>
                        <Button size="sm" variant="primary" disabled={exportingId === document._id} onClick={() => handleExport(document)}>
                          {exportingId === document._id ? '…' : 'PDF'}
                        </Button>
                        <Button size="sm" variant="danger" aria-label={`Delete ${document.title}`} onClick={() => setConfirming(document)}>×</Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No saved documents yet" description="Your drafts will appear here after you save them." className="hr-document-empty" />
            )}
          </section>
        </div>
      )}

      {confirming && (
        <Modal title="Delete this HR document?" onClose={() => setConfirming(null)} className="confirm-dialog">
          <p>“{confirming.title}” will be permanently removed from your organisation.</p>
          <div className="modal-actions">
            <Button onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
