import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { listBrandKits } from '../api/brandkits';
import {
  createAsset,
  downloadAsset,
  downloadFromUrl,
  getAsset,
  renderPdf,
  updateAsset,
} from '../api/assets';
import { useAuth } from '../context/AuthContext';

const today = () => new Date().toISOString().slice(0, 10);
const emptyChallan = () => ({
  challanNumber: '',
  issueDate: today(),
  senderName: '',
  senderAddress: '',
  recipientName: '',
  recipientAddress: '',
  recipientGstin: '',
  reason: 'sale',
  referenceNumber: '',
  vehicleNumber: '',
  transporterName: '',
  transportDocumentNumber: '',
  terms: '',
  lineItems: [{ description: '', quantity: 1, unit: '', hsnCode: '' }],
});

const reasonOptions = [
  ['sale', 'Sale'],
  ['sample', 'Sample'],
  ['job_work', 'Job work'],
  ['repair', 'Repair'],
  ['stock_transfer', 'Stock transfer'],
  ['other', 'Other'],
];

export default function DeliveryChallanEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const isNew = !id;
  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [name, setName] = useState('');
  const [challan, setChallan] = useState(emptyChallan);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listBrandKits()
      .then(({ data }) => {
        if (!active) return;
        setKits(data);
        if (isNew && data.length) setSelectedKit(data[0]._id);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load brand kits.');
      });

    if (!isNew) {
      getAsset(id)
        .then(({ data }) => {
          if (!active) return;
          if (data.type !== 'delivery-challan') {
            navigate('/assets', { replace: true });
            return;
          }
          setName(data.name || '');
          setSelectedKit(data.brandKit?._id || '');
          setChallan({ ...emptyChallan(), ...(data.data?.deliveryChallan || {}) });
        })
        .catch((requestError) => {
          if (active) setError(requestError.response?.data?.message || 'Delivery challan could not be loaded.');
        });
    }

    return () => { active = false; };
  }, [id, isNew, navigate]);

  const setField = (field, value) => setChallan((current) => ({ ...current, [field]: value }));
  const updateLine = (index, field, value) => setField(
    'lineItems',
    challan.lineItems.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
  );
  const addLine = () => setField('lineItems', [...challan.lineItems, { description: '', quantity: 1, unit: '', hsnCode: '' }]);
  const removeLine = (index) => setField('lineItems', challan.lineItems.filter((_, itemIndex) => itemIndex !== index));

  const persist = async () => {
    if (!selectedKit) throw new Error('Select a brand kit.');
    const payload = {
      brandKit: selectedKit,
      type: 'delivery-challan',
      name: name.trim() || `Delivery Challan - ${challan.recipientName || 'Recipient'}`,
      data: { deliveryChallan: challan },
    };
    const response = isNew
      ? await createAsset(payload)
      : await updateAsset(id, { name: payload.name, data: payload.data });
    setName(response.data.name);
    if (isNew) navigate(`/assets/delivery-challan/${response.data._id}`, { replace: true });
    return response.data;
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await persist();
      showToast('Delivery challan saved.', 'success');
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Delivery challan could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const saved = await persist();
      const { data } = await renderPdf(saved._id);
      if (data.exportUrl) await downloadFromUrl(data.exportUrl, `${saved.name}.pdf`);
      else await downloadAsset(saved._id, `${saved.name}.pdf`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <p className="eyebrow">Dispatch workflow</p>
          <h1 className="page-title">{isNew ? 'New Delivery Challan' : 'Edit Delivery Challan'}</h1>
          <p className="assets-subtitle">Prepare a branded goods-movement document. It is not a tax invoice.</p>
        </div>
      </header>
      {error && <div className="error" role="alert">{error}</div>}

      <section className="card">
        <div className="quotation-form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="challan-name">Document name</label>
            <input id="challan-name" className="form-input" maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder="Delivery Challan - Recipient" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-brand-kit">Brand kit</label>
            <select id="challan-brand-kit" className="form-input" value={selectedKit} onChange={(event) => setSelectedKit(event.target.value)}>
              <option value="">Select kit</option>
              {kits.map((kit) => <option key={kit._id} value={kit._id}>{kit.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-date">Challan date</label>
            <input id="challan-date" className="form-input" type="date" value={challan.issueDate} onChange={(event) => setField('issueDate', event.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-number">Challan number</label>
            <input id="challan-number" className="form-input" maxLength={80} value={challan.challanNumber} onChange={(event) => setField('challanNumber', event.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-reason">Reason for movement</label>
            <select id="challan-reason" className="form-input" value={challan.reason} onChange={(event) => setField('reason', event.target.value)}>
              {reasonOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-sender">Sender name</label>
            <input id="challan-sender" className="form-input" maxLength={160} value={challan.senderName} onChange={(event) => setField('senderName', event.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-recipient">Recipient name</label>
            <input id="challan-recipient" className="form-input" maxLength={160} value={challan.recipientName} onChange={(event) => setField('recipientName', event.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-sender-address">Sender address</label>
            <textarea id="challan-sender-address" className="form-input" rows="2" maxLength={1000} value={challan.senderAddress} onChange={(event) => setField('senderAddress', event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-recipient-address">Recipient address</label>
            <textarea id="challan-recipient-address" className="form-input" rows="2" maxLength={1000} value={challan.recipientAddress} onChange={(event) => setField('recipientAddress', event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-gstin">Recipient GSTIN (optional)</label>
            <input id="challan-gstin" className="form-input" maxLength={15} value={challan.recipientGstin} onChange={(event) => setField('recipientGstin', event.target.value.toUpperCase())} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-reference">Order / reference number</label>
            <input id="challan-reference" className="form-input" maxLength={80} value={challan.referenceNumber} onChange={(event) => setField('referenceNumber', event.target.value)} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="challan-transporter">Transporter</label>
          <input id="challan-transporter" className="form-input" maxLength={160} value={challan.transporterName} onChange={(event) => setField('transporterName', event.target.value)} />
        </div>
        <div className="quotation-form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="challan-vehicle">Vehicle number</label>
            <input id="challan-vehicle" className="form-input" maxLength={30} value={challan.vehicleNumber} onChange={(event) => setField('vehicleNumber', event.target.value.toUpperCase())} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="challan-transport-document">Transport document number</label>
            <input id="challan-transport-document" className="form-input" maxLength={80} value={challan.transportDocumentNumber} onChange={(event) => setField('transportDocumentNumber', event.target.value)} />
          </div>
        </div>

        <div className="card" style={{ boxShadow: 'none', border: '2px solid #000', padding: 16 }}>
          <div className="card-header">
            <h2 style={{ fontSize: 16 }}>Goods</h2>
            <button className="btn btn-sm btn-primary" type="button" onClick={addLine}>+ Add item</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Description</th><th>HSN (optional)</th><th>Quantity</th><th>Unit</th><th /></tr></thead>
              <tbody>
                {challan.lineItems.map((item, index) => (
                  <tr key={index}>
                    <td><input className="form-input" maxLength={300} value={item.description} onChange={(event) => updateLine(index, 'description', event.target.value)} aria-label={`Item ${index + 1} description`} required /></td>
                    <td><input className="form-input" inputMode="numeric" maxLength={8} value={item.hsnCode} onChange={(event) => updateLine(index, 'hsnCode', event.target.value)} aria-label={`Item ${index + 1} HSN code`} /></td>
                    <td><input className="form-input" type="number" min="0.001" max="1000000" step="any" value={item.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} aria-label={`Item ${index + 1} quantity`} /></td>
                    <td><input className="form-input" maxLength={20} value={item.unit} onChange={(event) => updateLine(index, 'unit', event.target.value)} aria-label={`Item ${index + 1} unit`} /></td>
                    <td>{challan.lineItems.length > 1 && <button type="button" className="btn btn-sm btn-danger" onClick={() => removeLine(index)} aria-label={`Remove item ${index + 1}`}>×</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="form-group" style={{ marginTop: 16 }}>
          <label className="form-label" htmlFor="challan-notes">Notes</label>
          <textarea id="challan-notes" className="form-input" rows="3" maxLength={2000} value={challan.terms} onChange={(event) => setField('terms', event.target.value)} />
        </div>
        <div className="flex gap-8" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" type="button" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save challan'}</button>
          <button className="btn btn-secondary" type="button" onClick={handleExport} disabled={exporting}>{exporting ? 'Exporting…' : 'Save & export PDF'}</button>
          <button className="btn btn-secondary" type="button" onClick={() => navigate('/assets')}>Back to assets</button>
        </div>
      </section>
    </div>
  );
}
