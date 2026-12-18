import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { listBrandKits } from '../api/brandkits';
import { getCurrentOrg } from '../api/orgs';
import {
  getAsset,
  createAsset,
  updateAsset,
  renderPdf,
  downloadAsset,
  recordInvoicePayment,
  sendInvoicePaymentReminder,
  getRecurringInvoiceSchedule,
  saveRecurringInvoiceSchedule,
  deleteRecurringInvoiceSchedule,
  createCreditNote,
} from '../api/assets';
import { INDIAN_STATES } from '../data/indiaStates';
import { useAuth } from '../context/AuthContext';

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const formatDateForInput = (date) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return localDate.toISOString().slice(0, 10);
};
const getDefaultNextRunDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return formatDateForInput(date);
};

export default function InvoiceEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, showToast } = useAuth();
  const isNew = !id;

  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [name, setName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [sellerUpiId, setSellerUpiId] = useState('');
  const [hsnCodes, setHsnCodes] = useState('');
  const [supplierStateCode, setSupplierStateCode] = useState('');
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState('');
  const [gstRate, setGstRate] = useState(18);
  const [isGstEnabled, setIsGstEnabled] = useState(true);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [lineItems, setLineItems] = useState([{ description: '', quantity: 1, rate: 0 }]);
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState('unpaid');
  const [reversedByCreditNote, setReversedByCreditNote] = useState('');
  const [payments, setPayments] = useState([]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentReference, setPaymentReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderSent, setReminderSent] = useState('');
  const [recurringSchedule, setRecurringSchedule] = useState(null);
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState('monthly');
  const [nextRunDate, setNextRunDate] = useState(getDefaultNextRunDate);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState('');
  const [creditNoteReason, setCreditNoteReason] = useState('');
  const [creatingCreditNote, setCreatingCreditNote] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getCurrentOrg().then(({ data }) => {
      if (isNew) {
        setSupplierStateCode(data.sellerStateCode || '');
        setGstin(data.sellerGstin || '');
        setSupplierName(data.name || '');
        setSellerUpiId(data.sellerUpiId || '');
      } else {
        setSupplierStateCode((current) => current || data.sellerStateCode || '');
        setGstin((current) => current || data.sellerGstin || '');
        setSupplierName((current) => current || data.name || '');
        setSellerUpiId((current) => current || data.sellerUpiId || '');
      }
    }).catch((requestError) => {
      setError(requestError.response?.data?.message || 'Could not load organization tax settings.');
    });
    listBrandKits().then(({ data }) => {
      setKits(data);
      if (data.length > 0 && isNew) setSelectedKit(data[0]._id);
    });
    if (!isNew) {
      getAsset(id).then(({ data }) => {
        setName(data.name);
        setInvoiceNumber(data.data?.invoiceData?.invoiceNumber || '');
        setSelectedKit(data.brandKit?._id || '');
        const inv = data.data?.invoiceData || {};
        setCustomerName(inv.customerName || '');
        setCustomerEmail(inv.customerEmail || '');
        setCustomerAddress(inv.customerAddress || '');
        setGstin((current) => inv.supplierGstin || inv.gstin || current);
        setSupplierName((current) => inv.supplierName || current);
        setSellerUpiId((current) => inv.sellerUpiId || current);
        setHsnCodes(inv.hsnCodes || '');
        setSupplierStateCode((current) => inv.supplierStateCode || current);
        setPlaceOfSupplyCode(inv.placeOfSupplyCode || '');
        setGstRate(inv.gstRate === undefined ? 18 : Number(inv.gstRate));
        setIsGstEnabled(inv.isGstEnabled !== false);
        setDiscountPercent(Number(inv.discountPercent) || 0);
        setLineItems(inv.lineItems?.length ? inv.lineItems : [{ description: '', quantity: 1, rate: 0 }]);
        setAmountPaid(Number(inv.amountPaid) || 0);
        setPaymentStatus(inv.paymentStatus || ((Number(inv.amountPaid) || 0) > 0 ? 'partial' : 'unpaid'));
        setReversedByCreditNote(inv.reversedByCreditNote || '');
        setPayments(Array.isArray(inv.payments) ? inv.payments : []);
      }).catch(() => navigate('/assets'));
    }
  }, [id]);

  useEffect(() => {
    if (!id || !user || user.isDemo) return;
    getRecurringInvoiceSchedule(id).then(({ data }) => {
      const schedule = data.schedule;
      setRecurringSchedule(schedule);
      if (schedule) {
        setRecurrenceEnabled(schedule.status === 'active' || schedule.status === 'processing');
        setRecurrenceFrequency(schedule.frequency);
        setNextRunDate(schedule.nextRunAt);
        setRecurrenceEndDate(schedule.endsAt || '');
      }
    }).catch((requestError) => {
      setError(requestError.response?.data?.message || 'Could not load recurring invoice settings.');
    });
  }, [id, user]);

  const updateItem = (i, field, value) => {
    setLineItems((prev) => prev.map((item, idx) => idx === i ? { ...item, [field]: value } : item));
  };

  const addItem = () => setLineItems((prev) => [...prev, { description: '', quantity: 1, rate: 0 }]);
  const removeItem = (i) => setLineItems((prev) => prev.filter((_, idx) => idx !== i));

  const subtotal = roundMoney(lineItems.reduce((sum, item) => sum + (item.quantity || 0) * (item.rate || 0), 0));
  const discount = roundMoney(subtotal * (Number(discountPercent) || 0) / 100);
  const taxableSubtotal = roundMoney(subtotal - discount);
  const taxAmount = isGstEnabled ? roundMoney(taxableSubtotal * Number(gstRate) / 100) : 0;
  const hasStateCodes = Boolean(supplierStateCode && placeOfSupplyCode);
  const intraState = supplierStateCode === placeOfSupplyCode;
  const cgst = isGstEnabled && hasStateCodes && intraState ? Math.round((taxAmount / 2 + Number.EPSILON) * 100) / 100 : 0;
  const sgst = isGstEnabled && hasStateCodes && intraState ? Math.round((taxAmount - cgst + Number.EPSILON) * 100) / 100 : 0;
  const igst = isGstEnabled && hasStateCodes && !intraState ? taxAmount : 0;
  const total = roundMoney(taxableSubtotal + cgst + sgst + igst);
  const balanceDue = roundMoney(Math.max(0, total - amountPaid));

  const getPayload = () => ({
    brandKit: selectedKit,
    type: 'invoice',
    name: name || 'Untitled Invoice',
    data: {
      invoiceData: {
        gstin,
        supplierGstin: gstin,
        supplierName,
        sellerUpiId,
        supplierStateCode,
        placeOfSupplyCode,
        gstRate: Number(gstRate),
        hsnCodes,
        isGstEnabled,
        discountPercent: Number(discountPercent) || 0,
        lineItems,
        customerName,
        customerEmail,
        customerAddress,
      },
    },
  });

  const handleSave = async () => {
    if (!selectedKit) { setError('Select a brand kit'); return; }
    if (isGstEnabled && (!supplierStateCode || !placeOfSupplyCode || !gstin)) {
      setError('Set the organization state and GSTIN, then choose the place of supply before enabling GST.');
      return;
    }
    setSaving(true); setError('');
    try {
      if (isNew) await createAsset(getPayload());
      else await updateAsset(id, getPayload());
      navigate('/assets');
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    } finally { setSaving(false); }
  };

  const handleExport = async () => {
    if (!selectedKit) { setError('Select a brand kit first'); return; }
    if (isGstEnabled && (!supplierStateCode || !placeOfSupplyCode || !gstin)) {
      setError('Set the organization state and GSTIN, then choose the place of supply before enabling GST.');
      return;
    }
    setExporting(true); setError('');
    try {
      let assetId = id;
      if (isNew) {
        const { data } = await createAsset(getPayload());
        assetId = data._id;
      }
      const { data } = await renderPdf(assetId);
      if (data.exportUrl) {
        window.open(data.exportUrl, '_blank');
      } else if (data.downloadUrl) {
        // Cloudinary unavailable — stream the PDF directly as a download.
        await downloadAsset(assetId, (name || 'invoice') + '.pdf');
      } else {
        setError(data?.error || data?.note || 'Export not available');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Export failed');
    } finally { setExporting(false); }
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();
    if (!id) return;
    setRecordingPayment(true);
    setError('');
    try {
      const { data } = await recordInvoicePayment(id, {
        amount: Number(paymentAmount),
        method: paymentMethod,
        paidAt: paymentDate,
        reference: paymentReference,
      });
      const invoiceData = data.data.invoiceData;
      setAmountPaid(Number(invoiceData.amountPaid) || 0);
      setPaymentStatus(invoiceData.paymentStatus || 'unpaid');
      setPayments(invoiceData.payments || []);
      setPaymentAmount('');
      setPaymentReference('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Payment could not be recorded.');
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleSendPaymentReminder = async () => {
    if (!id) return;
    setSendingReminder(true);
    setReminderSent('');
    setError('');
    try {
      await updateAsset(id, getPayload());
      const { data } = await sendInvoicePaymentReminder(id);
      setReminderSent(data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Payment reminder could not be sent.');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleSaveRecurringSchedule = async () => {
    if (!id) return;
    setSavingSchedule(true);
    setScheduleMessage('');
    setError('');
    try {
      if (recurrenceEnabled) {
        await updateAsset(id, getPayload());
        const { data } = await saveRecurringInvoiceSchedule(id, {
          frequency: recurrenceFrequency,
          nextRunAt: nextRunDate,
          endsAt: recurrenceEndDate || '',
        });
        setRecurringSchedule(data.schedule);
        setScheduleMessage('Recurring draft invoice schedule saved.');
      } else {
        await deleteRecurringInvoiceSchedule(id);
        setRecurringSchedule(null);
        setScheduleMessage('Recurring invoice schedule removed.');
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Recurring invoice schedule could not be saved.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCreateCreditNote = async () => {
    if (!id) return;
    if (creditNoteReason.trim().length < 3) {
      setError('Enter a reason for the credit note.');
      return;
    }
    setCreatingCreditNote(true);
    setError('');
    try {
      await updateAsset(id, getPayload());
      await createCreditNote(id, { reason: creditNoteReason });
      showToast('Full credit note created. Process any required refund separately.', 'success');
      navigate('/assets');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Credit note could not be created.');
    } finally {
      setCreatingCreditNote(false);
    }
  };

  const stateName = (code) => INDIAN_STATES.find(([stateCode]) => stateCode === code)?.[1] || code;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">{isNew ? 'New Invoice' : 'Edit Invoice'}</h1>
      </div>
      {error && <div className="error">{error}</div>}

      <div className="card">
        <div className="form-group">
          <label className="form-label">Invoice Name</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Invoice #001" />
        </div>
        {invoiceNumber && <div className="form-group"><label className="form-label">Invoice number</label><input className="form-input" value={invoiceNumber} readOnly /></div>}
        <div className="form-group">
          <label className="form-label">Brand Kit</label>
          <select className="form-input" value={selectedKit} onChange={(e) => setSelectedKit(e.target.value)}>
            <option value="">Select kit</option>
            {kits.map((k) => <option key={k._id} value={k._id}>{k.name}</option>)}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Customer name</label>
          <input className="form-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer or business name" />
        </div>
        <div className="form-group">
          <label className="form-label">Customer email</label>
          <input className="form-input" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="accounts@example.com" />
        </div>
        <div className="form-group">
          <label className="form-label">Customer address</label>
          <textarea className="form-input" rows="2" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder="Billing address" />
        </div>
        <div className="form-group">
          <label className="form-label">Supplier GSTIN</label>
          <input className="form-input" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="Set in Organization settings" maxLength={15} />
          <small>Manage the registered state and GSTIN in <Link to="/org">Organization settings</Link>.</small>
        </div>
        <div className="form-group">
          <label className="form-label">Supplier state</label>
          <input className="form-input" value={stateName(supplierStateCode)} readOnly placeholder="Set in Organization settings" />
        </div>
        <div className="form-group">
          <label className="form-label">UPI ID for QR payment</label>
          <input className="form-input" value={sellerUpiId} readOnly placeholder="Set in Organization settings" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="invoice-place-of-supply">Place of supply</label>
          <select id="invoice-place-of-supply" className="form-input" value={placeOfSupplyCode} onChange={(e) => setPlaceOfSupplyCode(e.target.value)}>
            <option value="">Select state</option>
            {INDIAN_STATES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">HSN / SAC Code</label>
          <input className="form-input" value={hsnCodes} onChange={(e) => setHsnCodes(e.target.value)} placeholder="8471" aria-describedby="invoice-hsn-help" />
          <small id="invoice-hsn-help">
            <a href="https://services.gst.gov.in/services/searchhsnsac" target="_blank" rel="noopener noreferrer">Search the GST portal HSN/SAC directory</a>.
            The portal may require a CAPTCHA; verify the code and applicable tax rate before issuing.
          </small>
        </div>
        <div className="form-group">
          <label className="form-label">Discount (%)</label>
          <input className="form-input" type="number" min="0" max="100" step="0.01" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="invoice-gst-rate">GST rate</label>
          <select id="invoice-gst-rate" className="form-input" value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))}>
            {[0, 0.25, 1.5, 3, 5, 12, 18, 40].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
          </select>
        </div>
        <div className="toggle-row">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13 }}>
            <input type="checkbox" checked={isGstEnabled} onChange={(event) => setIsGstEnabled(event.target.checked)} />
            Charge GST
          </label>
          {isGstEnabled && hasStateCodes && (
            <span>{intraState ? 'Intra-state: CGST + SGST' : 'Inter-state: IGST'}</span>
          )}
        </div>

        <div className="card" style={{ boxShadow: 'none', border: '2px solid #000', padding: 16 }}>
          <div className="card-header" style={{ marginBottom: 12 }}>
            <h3 style={{ fontSize: 16 }}>Line Items</h3>
            <button className="btn btn-sm btn-primary" onClick={addItem}>+ Add Item</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '40%' }}>Description</th>
                  <th>Qty</th>
                  <th>Rate (₹)</th>
                  <th>Amount (₹)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lineItems.map((item, i) => (
                  <tr key={i}>
                    <td><input className="form-input" value={item.description} onChange={(e) => updateItem(i, 'description', e.target.value)} placeholder="Item" /></td>
                    <td><input className="form-input" type="number" min={1} value={item.quantity} onChange={(e) => updateItem(i, 'quantity', Math.max(1, parseInt(e.target.value) || 1))} /></td>
                    <td><input className="form-input" type="number" min={0} value={item.rate} onChange={(e) => updateItem(i, 'rate', parseFloat(e.target.value) || 0)} /></td>
                    <td style={{ fontWeight: 700 }}>₹ {(item.quantity * item.rate).toFixed(2)}</td>
                    <td>{lineItems.length > 1 && <button className="btn btn-sm btn-danger" onClick={() => removeItem(i)}>×</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ textAlign: 'right', marginTop: 16, fontSize: 15 }}>
            <p>Subtotal: <strong>₹ {subtotal.toFixed(2)}</strong></p>
            {Number(discountPercent) > 0 && <p>Discount ({discountPercent}%): <strong>− ₹ {discount.toFixed(2)}</strong></p>}
            {Number(discountPercent) > 0 && <p>Taxable amount: <strong>₹ {taxableSubtotal.toFixed(2)}</strong></p>}
            {isGstEnabled && hasStateCodes && intraState && <><p>CGST ({Number(gstRate) / 2}%): <strong>₹ {cgst.toFixed(2)}</strong></p><p>SGST ({Number(gstRate) / 2}%): <strong>₹ {sgst.toFixed(2)}</strong></p></>}
            {isGstEnabled && hasStateCodes && !intraState && <p>IGST ({Number(gstRate)}%): <strong>₹ {igst.toFixed(2)}</strong></p>}
            {isGstEnabled && !hasStateCodes && <p className="error">Choose place of supply to calculate GST.</p>}
            {isGstEnabled && <small>Confirm the GST rate against the item’s HSN/SAC and current rules before issuing.</small>}
            <p style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>Total: ₹ {total.toFixed(2)}</p>
          </div>
        </div>

        <div className="flex gap-8" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || Boolean(reversedByCreditNote)}>{saving ? 'Saving…' : 'Save Invoice'}</button>
          <button className="btn btn-secondary" onClick={handleExport} disabled={exporting}>{exporting ? 'Exporting…' : 'Export PDF'}</button>
          <button className="btn btn-secondary" onClick={() => navigate('/assets')}>Back</button>
        </div>
      </div>

      {!isNew && (
        <section className="card invoice-payments-card" aria-labelledby="invoice-payments-title">
          <div className="card-header">
            <h2 id="invoice-payments-title" className="card-title">Payment tracking</h2>
            <span className="badge">{paymentStatus}</span>
          </div>
          <div className="invoice-payment-summary">
            <span>Total: <strong>₹ {total.toFixed(2)}</strong></span>
            <span>Paid: <strong>₹ {amountPaid.toFixed(2)}</strong></span>
            <span>Balance due: <strong>₹ {balanceDue.toFixed(2)}</strong></span>
          </div>
          {reversedByCreditNote && <p role="status">Reversed by credit note {reversedByCreditNote}.</p>}
          {balanceDue > 0 && paymentStatus !== 'reversed' && (
            <>
            <form className="invoice-payment-form" onSubmit={handleRecordPayment}>
              <div className="form-group">
                <label className="form-label" htmlFor="payment-amount">Payment amount (₹)</label>
                <input id="payment-amount" className="form-input" type="number" min="0.01" max={balanceDue} step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="payment-method">Method</label>
                <select id="payment-method" className="form-input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="payment-date">Payment date</label>
                <input id="payment-date" className="form-input" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="payment-reference">Reference (optional)</label>
                <input id="payment-reference" className="form-input" maxLength={120} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} />
              </div>
              <button className="btn btn-primary" type="submit" disabled={recordingPayment}>{recordingPayment ? 'Recording…' : 'Record payment'}</button>
            </form>
            <div className="flex gap-8" style={{ marginTop: 12 }}>
              <button className="btn btn-secondary" type="button" onClick={handleSendPaymentReminder} disabled={sendingReminder || !customerEmail.trim()}>
                {sendingReminder ? 'Sending reminder…' : 'Email payment reminder'}
              </button>
              {!customerEmail.trim() && <small>Add a customer email to send a reminder.</small>}
            </div>
            {reminderSent && <p role="status" style={{ marginTop: 8 }}>{reminderSent}</p>}
            </>
          )}
          {payments.length > 0 && (
            <ul className="invoice-payment-history">
              {payments.map((payment) => (
                <li key={payment.id}>
                  <span>{new Date(payment.paidAt).toLocaleDateString()} · {String(payment.method || 'other').replace('_', ' ')}</span>
                  {payment.reference && <small>{payment.reference}</small>}
                  <strong>₹ {Number(payment.amount).toFixed(2)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {!isNew && !user?.isDemo && !reversedByCreditNote && (
        <section className="card invoice-payments-card" aria-labelledby="recurring-invoice-title">
          <div className="card-header">
            <h2 id="recurring-invoice-title" className="card-title">Recurring invoice</h2>
            {recurringSchedule && <span className="badge">{recurringSchedule.status}</span>}
          </div>
          <label className="flex gap-8" style={{ alignItems: 'center', marginBottom: 12 }}>
            <input type="checkbox" checked={recurrenceEnabled} onChange={(event) => setRecurrenceEnabled(event.target.checked)} />
            Create draft invoices on a schedule
          </label>
          {recurrenceEnabled && (
            <div className="invoice-payment-form">
              <div className="form-group">
                <label className="form-label" htmlFor="recurrence-frequency">Repeat</label>
                <select id="recurrence-frequency" className="form-input" value={recurrenceFrequency} onChange={(event) => setRecurrenceFrequency(event.target.value)}>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="recurrence-next-run">First draft date</label>
                <input id="recurrence-next-run" className="form-input" type="date" min={formatDateForInput(new Date())} value={nextRunDate} onChange={(event) => setNextRunDate(event.target.value)} required />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="recurrence-end-date">Stop after (optional)</label>
                <input id="recurrence-end-date" className="form-input" type="date" min={nextRunDate} value={recurrenceEndDate} onChange={(event) => setRecurrenceEndDate(event.target.value)} />
              </div>
            </div>
          )}
          {!isNew && (
            <section className="card invoice-payments-card" aria-labelledby="credit-note-title">
              <div className="card-header">
                <h2 id="credit-note-title" className="card-title">Credit note</h2>
              </div>
              {reversedByCreditNote ? (
                <p>This invoice was reversed by credit note {reversedByCreditNote}. Refunds, if due, must be processed separately.</p>
              ) : (
                <>
                  <p>Creates a full reversal of this invoice, including its original GST calculation. This does not automatically refund money already received.</p>
                  <div className="form-group" style={{ marginTop: 12 }}>
                    <label className="form-label" htmlFor="credit-note-reason">Reason</label>
                    <textarea id="credit-note-reason" className="form-input" value={creditNoteReason} onChange={(event) => setCreditNoteReason(event.target.value)} maxLength={500} rows={3} />
                  </div>
                  <button className="btn btn-secondary" type="button" onClick={handleCreateCreditNote} disabled={creatingCreditNote || creditNoteReason.trim().length < 3}>
                    {creatingCreditNote ? 'Creating credit note…' : 'Create full credit note'}
                  </button>
                </>
              )}
            </section>
          )}
          {recurringSchedule && <p>Next draft date: {recurringSchedule.nextRunAt}</p>}
          <button
            className="btn btn-secondary"
            type="button"
            onClick={handleSaveRecurringSchedule}
            disabled={savingSchedule || (!recurrenceEnabled && !recurringSchedule)}
            style={{ marginTop: 12 }}
          >
            {savingSchedule ? 'Saving schedule…' : recurrenceEnabled ? 'Save schedule' : 'Remove schedule'}
          </button>
          {scheduleMessage && <p role="status" style={{ marginTop: 8 }}>{scheduleMessage}</p>}
        </section>
      )}
    </div>
  );
}
