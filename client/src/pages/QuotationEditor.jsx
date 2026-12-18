import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { listBrandKits } from '../api/brandkits';
import {
  convertOrderToInvoice,
  convertQuotationToOrder,
  createAsset,
  downloadAsset,
  downloadFromUrl,
  getAsset,
  renderPdf,
  updateAsset,
  updateSalesOrderStatus,
} from '../api/assets';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Primitives';

const today = () => new Date().toISOString().slice(0, 10);
const dateInDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const emptyQuotation = () => ({
  customerName: '',
  customerEmail: '',
  customerAddress: '',
  issueDate: today(),
  validUntil: dateInDays(30),
  discountPercent: 0,
  terms: '',
  status: 'draft',
  lineItems: [{ description: '', quantity: 1, rate: 0 }],
});

export default function QuotationEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const isNew = !id;
  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [name, setName] = useState('');
  const [quote, setQuote] = useState(emptyQuotation);
  const [assetType, setAssetType] = useState('quotation');
  const [assetId, setAssetId] = useState(id || '');
  const [asset, setAsset] = useState(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [converting, setConverting] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState('Quoted');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrier, setCarrier] = useState('');
  const [ewayBill, setEwayBill] = useState('');
  const [error, setError] = useState('');
  const readOnly = assetType === 'sales-order' || quote.status === 'converted';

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
          if (!['quotation', 'sales-order'].includes(data.type)) {
            navigate('/assets', { replace: true });
            return;
          }
          setAssetType(data.type);
          setAssetId(data._id);
          setAsset(data);
          setName(data.name || '');
          setSelectedKit(data.brandKit?._id || '');
          setQuote({ ...emptyQuotation(), ...(data.data?.quoteData || {}) });
          setPipelineStatus(data.data?.quoteData?.pipelineStatus || 'Quoted');
          setTrackingNumber(data.data?.quoteData?.trackingNumber || '');
          setCarrier(data.data?.quoteData?.carrier || '');
          setEwayBill(data.data?.quoteData?.ewayBill || '');
        })
        .catch((requestError) => {
          if (active) {
            setError(requestError.response?.data?.message || 'Quotation could not be loaded.');
          }
        });
    }
    return () => { active = false; };
  }, [id, isNew, navigate]);

  const totals = useMemo(() => {
    const subtotal = quote.lineItems.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0),
      0,
    );
    const discount = subtotal * (Number(quote.discountPercent) || 0) / 100;
    return { subtotal, discount, total: subtotal - discount };
  }, [quote]);

  const setField = (field, value) => setQuote((current) => ({ ...current, [field]: value }));
  const updateLine = (index, field, value) => setField(
    'lineItems',
    quote.lineItems.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
  );

  const persist = async () => {
    if (asset && (asset.type === 'sales-order' || asset.data?.quoteData?.status === 'converted')) return asset;
    if (!selectedKit) throw new Error('Select a brand kit.');
    const payload = {
      brandKit: selectedKit,
      type: 'quotation',
      name: name.trim() || `Quotation - ${quote.customerName || 'Customer'}`,
      data: { quoteData: quote },
    };
    const response = isNew
      ? await createAsset(payload)
      : await updateAsset(assetId, { name: payload.name, data: payload.data });
    setAssetId(response.data._id);
    setAsset(response.data);
    setName(response.data.name);
    if (isNew) navigate(`/assets/quotation/${response.data._id}`, { replace: true });
    return response.data;
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await persist();
      showToast('Quotation saved.', 'success');
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Quotation could not be saved.');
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

  const handleConvert = async () => {
    setConverting(true);
    setError('');
    try {
      if (assetType === 'sales-order') {
        const { data } = await convertOrderToInvoice(assetId);
        navigate(`/assets/invoice/${data._id}`);
      } else {
        const saved = await persist();
        const { data } = await convertQuotationToOrder(saved._id);
        navigate(`/assets/sales-order/${data._id}`);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  const handleStatusUpdate = async () => {
    setStatusUpdating(true);
    setError('');
    try {
      const { data } = await updateSalesOrderStatus(assetId, { status: pipelineStatus, trackingNumber, carrier, ewayBill });
      setPipelineStatus(data.data?.quoteData?.pipelineStatus || pipelineStatus);
      setTrackingNumber(data.data?.quoteData?.trackingNumber || '');
      setCarrier(data.data?.quoteData?.carrier || '');
      setEwayBill(data.data?.quoteData?.ewayBill || '');
      showToast('Sales order status updated.', 'success');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update sales order status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const addLine = () => setField('lineItems', [...quote.lineItems, { description: '', quantity: 1, rate: 0 }]);
  const removeLine = (index) => setField('lineItems', quote.lineItems.filter((_, itemIndex) => itemIndex !== index));
  const isOrder = assetType === 'sales-order';
  const title = isOrder ? 'Sales Order' : 'Quotation';

  return (
    <div>
      <header className="page-header">
        <div>
          <p className="eyebrow">{isOrder ? 'Order workflow' : 'Sales workflow'}</p>
          <h1 className="page-title">{isNew ? 'New Quotation' : `${readOnly ? '' : 'Edit '}${title}`}</h1>
        </div>
      </header>
      {error && <div className="error" role="alert">{error}</div>}

      <section className="card">
        <div className="form-group">
          <label className="form-label" htmlFor="quotation-name">{title} name</label>
          <input id="quotation-name" className="form-input" value={name} disabled={readOnly} onChange={(event) => setName(event.target.value)} placeholder="Quotation - Customer" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="quotation-brand-kit">Brand kit</label>
          <select id="quotation-brand-kit" className="form-input" value={selectedKit} disabled={readOnly} onChange={(event) => setSelectedKit(event.target.value)}>
            <option value="">Select kit</option>
            {kits.map((kit) => <option key={kit._id} value={kit._id}>{kit.name}</option>)}
          </select>
        </div>

        <div className="quotation-form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="quotation-customer">Customer name</label>
            <input id="quotation-customer" className="form-input" value={quote.customerName} disabled={readOnly} maxLength={160} onChange={(event) => setField('customerName', event.target.value)} required />
        </div>
          <div className="form-group">
            <label className="form-label" htmlFor="quotation-email">Customer email</label>
            <input id="quotation-email" className="form-input" type="email" value={quote.customerEmail} disabled={readOnly} maxLength={254} onChange={(event) => setField('customerEmail', event.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="quotation-date">Quotation date</label>
            <input id="quotation-date" className="form-input" type="date" value={quote.issueDate} disabled={readOnly} onChange={(event) => setField('issueDate', event.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="quotation-validity">Valid until</label>
            <input id="quotation-validity" className="form-input" type="date" value={quote.validUntil} disabled={readOnly} onChange={(event) => setField('validUntil', event.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="quotation-address">Customer address</label>
          <textarea id="quotation-address" className="form-input" rows="2" maxLength={1000} value={quote.customerAddress} disabled={readOnly} onChange={(event) => setField('customerAddress', event.target.value)} />
        </div>

        <div className="card" style={{ boxShadow: 'none', border: '2px solid #000', padding: 16 }}>
          <div className="card-header">
            <h2 style={{ fontSize: 16 }}>Line items</h2>
            {!readOnly && <button className="btn btn-sm btn-primary" type="button" onClick={addLine}>+ Add item</button>}
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Description</th>{isOrder && <th>SKU</th>}<th>Qty</th><th>Rate (₹)</th><th>Amount (₹)</th>{!readOnly && <th />}</tr></thead>
              <tbody>
                {quote.lineItems.map((item, index) => (
                  <tr key={index}>
                    <td><input className="form-input" value={item.description} disabled={readOnly} maxLength={300} onChange={(event) => updateLine(index, 'description', event.target.value)} aria-label={`Line ${index + 1} description`} /></td>
                    {isOrder && <td><input className="form-input" value={item.sku || ''} disabled={readOnly} maxLength={80} onChange={(event) => updateLine(index, 'sku', event.target.value.toUpperCase())} aria-label={`Line ${index + 1} SKU`} /></td>}
                    <td><input className="form-input" type="number" min="0.01" step="any" value={item.quantity} disabled={readOnly} onChange={(event) => updateLine(index, 'quantity', event.target.value)} aria-label={`Line ${index + 1} quantity`} /></td>
                    <td><input className="form-input" type="number" min="0" step="0.01" value={item.rate} disabled={readOnly} onChange={(event) => updateLine(index, 'rate', event.target.value)} aria-label={`Line ${index + 1} rate`} /></td>
                    <td><strong>₹ {(Number(item.quantity || 0) * Number(item.rate || 0)).toFixed(2)}</strong></td>
                    {!readOnly && <td>{quote.lineItems.length > 1 && <button type="button" className="btn btn-sm btn-danger" onClick={() => removeLine(index)} aria-label={`Remove line ${index + 1}`}>×</button>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="quotation-totals">
            {!readOnly && (
              <label className="quotation-discount">
                Discount (%)
                <input className="form-input" type="number" min="0" max="100" step="0.01" value={quote.discountPercent} onChange={(event) => setField('discountPercent', event.target.value)} />
              </label>
            )}
            <p>Subtotal: <strong>₹ {totals.subtotal.toFixed(2)}</strong></p>
            {Number(quote.discountPercent) > 0 && <p>Discount ({quote.discountPercent}%): <strong>− ₹ {totals.discount.toFixed(2)}</strong></p>}
            <p className="quotation-grand-total">Total: ₹ {totals.total.toFixed(2)}</p>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 16 }}>
          <label className="form-label" htmlFor="quotation-terms">Terms and conditions</label>
          <textarea id="quotation-terms" className="form-input" rows="4" maxLength={5000} value={quote.terms} disabled={readOnly} onChange={(event) => setField('terms', event.target.value)} />
        </div>
        {!isOrder && !readOnly && (
          <div className="form-group quotation-status">
            <label className="form-label" htmlFor="quotation-status">Status</label>
            <select id="quotation-status" className="form-input" value={quote.status} onChange={(event) => setField('status', event.target.value)}>
              <option value="draft">Draft</option>
              <option value="accepted">Accepted</option>
            </select>
          </div>
        )}

        {isOrder && (
          <section className="card" style={{ boxShadow: 'none', border: '2px solid #000', padding: 16, marginTop: 16 }}>
            <h2 style={{ fontSize: 16 }}>Dispatch status</h2>
            <div className="quotation-form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="order-pipeline-status">Pipeline status</label>
                <select id="order-pipeline-status" className="form-input" value={pipelineStatus} onChange={(event) => setPipelineStatus(event.target.value)}>
                  {['Quoted', 'Confirmed', 'Packed', 'Dispatched', 'Delivered'].map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="order-tracking">Tracking number</label>
                <input id="order-tracking" className="form-input" maxLength={80} value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="order-carrier">Carrier</label>
                <input id="order-carrier" className="form-input" maxLength={160} value={carrier} onChange={(event) => setCarrier(event.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="order-eway">E-way bill number</label>
                <input id="order-eway" className="form-input" maxLength={30} value={ewayBill} onChange={(event) => setEwayBill(event.target.value)} />
              </div>
            </div>
            {quote.statusTimeline?.length > 0 && (
              <p><strong>Timeline:</strong> {quote.statusTimeline.map((entry) => `${entry.status} (${new Date(entry.at).toLocaleDateString()})`).join(' → ')}</p>
            )}
            <Button type="button" onClick={handleStatusUpdate} disabled={statusUpdating}>{statusUpdating ? 'Updating…' : 'Update dispatch status'}</Button>
          </section>
        )}

        <div className="flex gap-8" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          {!readOnly && <button className="btn btn-primary" type="button" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : `Save ${title}`}</button>}
          <button className="btn btn-secondary" type="button" onClick={handleExport} disabled={exporting}>{exporting ? 'Exporting…' : 'Export PDF'}</button>
          {((!isOrder && quote.status === 'accepted' && !readOnly) || (isOrder && !quote.convertedToInvoice)) && (
            <button className="btn btn-primary" type="button" onClick={handleConvert} disabled={converting}>
              {converting ? 'Converting…' : isOrder ? 'Convert to Invoice' : 'Create Sales Order'}
            </button>
          )}
          {isOrder && quote.convertedToInvoice && <p role="status">Invoice created for this order.</p>}
          <button className="btn btn-secondary" type="button" onClick={() => navigate('/assets')}>Back to assets</button>
        </div>
      </section>
    </div>
  );
}
