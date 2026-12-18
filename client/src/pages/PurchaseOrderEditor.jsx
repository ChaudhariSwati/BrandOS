import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { listBrandKits } from '../api/brandkits';
import { createAsset, downloadAsset, downloadFromUrl, getAsset, renderPdf, updateAsset } from '../api/assets';
import { useAuth } from '../context/AuthContext';

const today = () => new Date().toISOString().slice(0, 10);
const emptyPo = () => ({
  poNumber: '',
  vendorName: '',
  vendorEmail: '',
  vendorAddress: '',
  shipTo: '',
  issueDate: today(),
  expectedDate: '',
  discountPercent: 0,
  terms: '',
  status: 'draft',
  lineItems: [{ description: '', hsnCode: '', unit: '', quantity: 1, rate: 0 }],
});

export default function PurchaseOrderEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const isNew = !id;
  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [name, setName] = useState('');
  const [po, setPo] = useState(emptyPo);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listBrandKits().then(({ data }) => {
      if (!active) return;
      setKits(data);
      if (isNew && data.length) setSelectedKit(data[0]._id);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Could not load brand kits.');
    });
    if (!isNew) {
      getAsset(id).then(({ data }) => {
        if (!active) return;
        if (data.type !== 'purchase-order') return navigate('/assets', { replace: true });
        setName(data.name || '');
        setSelectedKit(data.brandKit?._id || '');
        setPo({ ...emptyPo(), ...(data.data?.purchaseOrder || {}) });
      }).catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Purchase order could not be loaded.');
      });
    }
    return () => { active = false; };
  }, [id, isNew, navigate]);

  const setField = (field, value) => setPo((current) => ({ ...current, [field]: value }));
  const updateLine = (index, field, value) => setField('lineItems', po.lineItems.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  const addLine = () => setField('lineItems', [...po.lineItems, { description: '', hsnCode: '', unit: '', quantity: 1, rate: 0 }]);
  const removeLine = (index) => setField('lineItems', po.lineItems.filter((_, itemIndex) => itemIndex !== index));
  const subtotal = po.lineItems.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0), 0);
  const discount = subtotal * Number(po.discountPercent || 0) / 100;

  const persist = async () => {
    if (!selectedKit) throw new Error('Select a brand kit.');
    const payload = {
      brandKit: selectedKit,
      type: 'purchase-order',
      name: name.trim() || `PO ${po.poNumber || 'Draft'}`,
      data: { purchaseOrder: po },
    };
    const response = isNew ? await createAsset(payload) : await updateAsset(id, { name: payload.name, data: payload.data });
    setName(response.data.name);
    if (isNew) navigate(`/assets/purchase-order/${response.data._id}`, { replace: true });
    return response.data;
  };

  const handleSave = async () => {
    setSaving(true); setError('');
    try { await persist(); showToast('Purchase order saved.', 'success'); }
    catch (requestError) { setError(requestError.response?.data?.message || requestError.message || 'Purchase order could not be saved.'); }
    finally { setSaving(false); }
  };

  const handleExport = async () => {
    setExporting(true); setError('');
    try {
      const saved = await persist();
      const { data } = await renderPdf(saved._id);
      if (data.exportUrl) await downloadFromUrl(data.exportUrl, `${saved.name}.pdf`);
      else await downloadAsset(saved._id, `${saved.name}.pdf`);
    } catch (requestError) { setError(requestError.response?.data?.message || requestError.message || 'PDF export failed.'); }
    finally { setExporting(false); }
  };

  return (
    <div>
      <header className="page-header"><div><p className="eyebrow">Procurement workflow</p><h1 className="page-title">{isNew ? 'New Purchase Order' : 'Edit Purchase Order'}</h1></div></header>
      {error && <div className="error" role="alert">{error}</div>}
      <section className="card">
        <div className="quotation-form-grid">
          <div className="form-group"><label className="form-label" htmlFor="po-name">Document name</label><input id="po-name" className="form-input" maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-kit">Brand kit</label><select id="po-kit" className="form-input" value={selectedKit} onChange={(event) => setSelectedKit(event.target.value)}><option value="">Select kit</option>{kits.map((kit) => <option key={kit._id} value={kit._id}>{kit.name}</option>)}</select></div>
          <div className="form-group"><label className="form-label" htmlFor="po-number">PO number</label><input id="po-number" className="form-input" maxLength={80} value={po.poNumber} onChange={(event) => setField('poNumber', event.target.value)} required /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-status">Status</label><select id="po-status" className="form-input" value={po.status} onChange={(event) => setField('status', event.target.value)}><option value="draft">Draft</option><option value="issued">Issued</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></select></div>
          <div className="form-group"><label className="form-label" htmlFor="po-date">PO date</label><input id="po-date" className="form-input" type="date" value={po.issueDate} onChange={(event) => setField('issueDate', event.target.value)} required /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-expected">Expected date</label><input id="po-expected" className="form-input" type="date" value={po.expectedDate} onChange={(event) => setField('expectedDate', event.target.value)} /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-vendor">Vendor name</label><input id="po-vendor" className="form-input" maxLength={160} value={po.vendorName} onChange={(event) => setField('vendorName', event.target.value)} required /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-vendor-email">Vendor email</label><input id="po-vendor-email" className="form-input" type="email" maxLength={254} value={po.vendorEmail} onChange={(event) => setField('vendorEmail', event.target.value)} /></div>
        </div>
        <div className="quotation-form-grid">
          <div className="form-group"><label className="form-label" htmlFor="po-vendor-address">Vendor address</label><textarea id="po-vendor-address" className="form-input" rows="3" maxLength={1000} value={po.vendorAddress} onChange={(event) => setField('vendorAddress', event.target.value)} /></div>
          <div className="form-group"><label className="form-label" htmlFor="po-ship-to">Ship to</label><textarea id="po-ship-to" className="form-input" rows="3" maxLength={1000} value={po.shipTo} onChange={(event) => setField('shipTo', event.target.value)} /></div>
        </div>
        <div className="card" style={{ boxShadow: 'none', border: '2px solid #000', padding: 16 }}>
          <div className="card-header"><h2 style={{ fontSize: 16 }}>Line items</h2><button className="btn btn-sm btn-primary" type="button" onClick={addLine}>+ Add item</button></div>
          <div className="table-wrap"><table><thead><tr><th>Description</th><th>HSN</th><th>Qty</th><th>Unit</th><th>Rate (₹)</th><th>Amount (₹)</th><th /></tr></thead><tbody>
            {po.lineItems.map((item, index) => (
              <tr key={index}>
                <td><input className="form-input" maxLength={300} value={item.description} onChange={(event) => updateLine(index, 'description', event.target.value)} required /></td>
                <td><input className="form-input" inputMode="numeric" maxLength={8} value={item.hsnCode} onChange={(event) => updateLine(index, 'hsnCode', event.target.value)} /></td>
                <td><input className="form-input" type="number" min="0.001" max="1000000" step="any" value={item.quantity} onChange={(event) => updateLine(index, 'quantity', event.target.value)} /></td>
                <td><input className="form-input" maxLength={20} value={item.unit} onChange={(event) => updateLine(index, 'unit', event.target.value)} /></td>
                <td><input className="form-input" type="number" min="0" max="1000000000" step="0.01" value={item.rate} onChange={(event) => updateLine(index, 'rate', event.target.value)} /></td>
                <td><strong>₹ {(Number(item.quantity || 0) * Number(item.rate || 0)).toFixed(2)}</strong></td>
                <td>{po.lineItems.length > 1 && <button type="button" className="btn btn-sm btn-danger" onClick={() => removeLine(index)}>×</button>}</td>
              </tr>
            ))}
          </tbody></table></div>
          <div className="quotation-totals">
            <label className="quotation-discount">Discount (%)<input className="form-input" type="number" min="0" max="100" step="0.01" value={po.discountPercent} onChange={(event) => setField('discountPercent', event.target.value)} /></label>
            <p>Subtotal: <strong>₹ {subtotal.toFixed(2)}</strong></p>
            {Number(po.discountPercent) > 0 && <p>Discount: <strong>− ₹ {discount.toFixed(2)}</strong></p>}
            <p className="quotation-grand-total">Total: ₹ {(subtotal - discount).toFixed(2)}</p>
          </div>
        </div>
        <div className="form-group" style={{ marginTop: 16 }}><label className="form-label" htmlFor="po-terms">Terms and conditions</label><textarea id="po-terms" className="form-input" rows="4" maxLength={5000} value={po.terms} onChange={(event) => setField('terms', event.target.value)} /></div>
        <div className="flex gap-8" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" type="button" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save purchase order'}</button>
          <button className="btn btn-secondary" type="button" onClick={handleExport} disabled={exporting}>{exporting ? 'Exporting…' : 'Save & export PDF'}</button>
          <button className="btn btn-secondary" type="button" onClick={() => navigate('/assets')}>Back to assets</button>
        </div>
      </section>
    </div>
  );
}
