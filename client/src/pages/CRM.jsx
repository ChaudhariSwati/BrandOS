import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Input, Modal, Select, Table } from '../components/ui/Primitives';
import { addPartyLedgerEntry, createParty, getParty, listParties, updateParty } from '../api/crm';

const emptyParty = {
  type: 'customer',
  name: '',
  email: '',
  phone: '',
  gstin: '',
  billingAddress: '',
  shippingAddress: '',
  notes: '',
};

export default function CRM() {
  const { showToast } = useAuth();
  const [parties, setParties] = useState([]);
  const [filter, setFilter] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [details, setDetails] = useState(null);
  const [partyModal, setPartyModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [party, setParty] = useState(emptyParty);
  const [ledgerModal, setLedgerModal] = useState(false);
  const [ledger, setLedger] = useState({ direction: 'debit', amount: '', entryDate: new Date().toISOString().slice(0, 10), description: '', referenceType: '', referenceId: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadParties = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await listParties(filter);
      const nextParties = Array.isArray(data) ? data : (data.items || []);
      setParties(nextParties);
      if (selectedId && !nextParties.some((item) => item._id === selectedId)) setSelectedId('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load contacts.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (id) => {
    if (!id) {
      setDetails(null);
      return;
    }
    setError('');
    try {
      const { data } = await getParty(id);
      setDetails(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load party details.');
    }
  };

  useEffect(() => { loadParties(); }, [filter]);
  useEffect(() => { loadDetails(selectedId); }, [selectedId]);

  const openParty = (item = null) => {
    setEditing(item);
    setParty(item ? {
      type: item.type,
      name: item.name,
      email: item.email || '',
      phone: item.phone || '',
      gstin: item.gstin || '',
      billingAddress: item.billingAddress || '',
      shippingAddress: item.shippingAddress || '',
      notes: item.notes || '',
      active: item.active !== false,
    } : emptyParty);
    setPartyModal(true);
  };

  const saveParty = async () => {
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateParty(editing._id, party);
        showToast('Party updated.', 'success');
      } else {
        const { data } = await createParty(party);
        setSelectedId(data._id);
        showToast('Party added.', 'success');
      }
      setPartyModal(false);
      await loadParties();
      if (selectedId) await loadDetails(selectedId);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save party.');
    } finally {
      setSaving(false);
    }
  };

  const saveLedger = async () => {
    setSaving(true);
    setError('');
    try {
      await addPartyLedgerEntry(selectedId, ledger);
      setLedgerModal(false);
      setLedger({ direction: 'debit', amount: '', entryDate: new Date().toISOString().slice(0, 10), description: '', referenceType: '', referenceId: '' });
      showToast('Ledger entry added.', 'success');
      await loadDetails(selectedId);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save ledger entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div><p className="eyebrow">Business contacts</p><h1 className="page-title">Customers & Vendors</h1></div>
        <Button onClick={() => openParty()}>＋ Add party</Button>
      </header>
      {error && <div className="error" role="alert">{error}</div>}

      <div className="quotation-form-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Directory</h2>
            <Select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter parties">
              <option value="">All parties</option>
              <option value="customer">Customers</option>
              <option value="vendor">Vendors</option>
              <option value="both">Both</option>
            </Select>
          </div>
          {loading ? <p role="status">Loading contacts…</p> : parties.length === 0 ? (
            <EmptyState title="No contacts yet" description="Add a customer or vendor to track GST details and documents." action={<Button onClick={() => openParty()}>Add party</Button>} />
          ) : (
            <div className="table-wrap">
              <Table>
                <thead><tr><th>Name</th><th>Type</th><th>GSTIN</th><th /></tr></thead>
                <tbody>
                  {parties.map((item) => (
                    <tr key={item._id}>
                      <td><button className="text-link" onClick={() => setSelectedId(item._id)}><strong>{item.name}</strong></button><br /><small>{item.email || item.phone || '—'}</small></td>
                      <td><Badge>{item.type}</Badge></td>
                      <td>{item.gstin || '—'}</td>
                      <td><Button size="sm" variant="secondary" onClick={() => openParty(item)}>Edit</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </section>

        <section className="card">
          {!details ? (
            <EmptyState title="Select a party" description="View contact details, ledger balance, and linked documents." />
          ) : (
            <>
              <div className="card-header">
                <h2 className="card-title">{details.party.name}</h2>
                <Badge>{details.party.type}</Badge>
              </div>
              <p><strong>Email:</strong> {details.party.email || '—'}<br /><strong>Phone:</strong> {details.party.phone || '—'}<br /><strong>GSTIN:</strong> {details.party.gstin || '—'}</p>
              {details.party.billingAddress && <p><strong>Billing:</strong> {details.party.billingAddress}</p>}
              {details.party.shippingAddress && <p><strong>Shipping:</strong> {details.party.shippingAddress}</p>}
              <div className="stat-card" style={{ padding: 14, marginTop: 12 }}>
                <div className="stat-label">Ledger balance</div>
                <div className="stat-value" style={{ fontSize: 24 }}>₹ {Number(details.balance || 0).toFixed(2)}</div>
              </div>
              <div className="modal-actions" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
                <Button size="sm" onClick={() => setLedgerModal(true)}>＋ Ledger entry</Button>
                <Button size="sm" variant="secondary" onClick={() => openParty(details.party)}>Edit party</Button>
              </div>

              <h3 style={{ marginTop: 20 }}>Ledger</h3>
              {details.ledger.length === 0 ? <p>No ledger entries.</p> : (
                <div className="table-wrap"><Table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th></tr></thead><tbody>
                  {details.ledger.map((entry) => (
                    <tr key={entry._id}><td>{new Date(entry.entryDate).toLocaleDateString()}</td><td><Badge tone={entry.direction === 'debit' ? 'danger' : 'success'}>{entry.direction}</Badge></td><td>{entry.description || entry.referenceId || '—'}</td><td>₹ {Number(entry.amount).toFixed(2)}</td></tr>
                  ))}
                </tbody></Table></div>
              )}

              <h3 style={{ marginTop: 20 }}>Document history</h3>
              {details.documents.length === 0 ? <p>No documents linked to this party yet.</p> : (
                <div className="table-wrap"><Table><thead><tr><th>Document</th><th>Type</th><th>Updated</th></tr></thead><tbody>
                  {details.documents.map((document) => (
                    <tr key={document._id}><td><strong>{document.name}</strong></td><td><Badge>{document.type}</Badge></td><td>{new Date(document.updatedAt).toLocaleDateString()}</td></tr>
                  ))}
                </tbody></Table></div>
              )}
            </>
          )}
        </section>
      </div>

      {partyModal && (
        <Modal title={editing ? 'Edit party' : 'Add party'} onClose={() => setPartyModal(false)}>
          <div className="quotation-form-grid">
            <div className="form-group"><label className="form-label" htmlFor="party-type">Type</label><Select id="party-type" value={party.type} onChange={(event) => setParty({ ...party, type: event.target.value })}><option value="customer">Customer</option><option value="vendor">Vendor</option><option value="both">Both</option></Select></div>
            <div className="form-group"><label className="form-label" htmlFor="party-name">Name</label><Input id="party-name" maxLength={160} value={party.name} onChange={(event) => setParty({ ...party, name: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="party-email">Email</label><Input id="party-email" type="email" maxLength={254} value={party.email} onChange={(event) => setParty({ ...party, email: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="party-phone">Phone</label><Input id="party-phone" maxLength={30} value={party.phone} onChange={(event) => setParty({ ...party, phone: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="party-gstin">GSTIN</label><Input id="party-gstin" maxLength={15} value={party.gstin} onChange={(event) => setParty({ ...party, gstin: event.target.value.toUpperCase() })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="party-billing">Billing address</label><Input id="party-billing" maxLength={1000} value={party.billingAddress} onChange={(event) => setParty({ ...party, billingAddress: event.target.value })} /></div>
          </div>
          <div className="form-group"><label className="form-label" htmlFor="party-shipping">Shipping address</label><Input id="party-shipping" maxLength={1000} value={party.shippingAddress} onChange={(event) => setParty({ ...party, shippingAddress: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="party-notes">Notes</label><Input id="party-notes" maxLength={2000} value={party.notes} onChange={(event) => setParty({ ...party, notes: event.target.value })} /></div>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setPartyModal(false)}>Cancel</Button><Button onClick={saveParty} disabled={saving}>{saving ? 'Saving…' : 'Save party'}</Button></div>
        </Modal>
      )}

      {ledgerModal && (
        <Modal title="Add ledger entry" onClose={() => setLedgerModal(false)}>
          <div className="form-group"><label className="form-label" htmlFor="ledger-direction">Direction</label><Select id="ledger-direction" value={ledger.direction} onChange={(event) => setLedger({ ...ledger, direction: event.target.value })}><option value="debit">Debit / amount due</option><option value="credit">Credit / payment or adjustment</option></Select></div>
          <div className="form-group"><label className="form-label" htmlFor="ledger-amount">Amount</label><Input id="ledger-amount" type="number" min="0.01" step="0.01" value={ledger.amount} onChange={(event) => setLedger({ ...ledger, amount: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="ledger-date">Entry date</label><Input id="ledger-date" type="date" value={ledger.entryDate} onChange={(event) => setLedger({ ...ledger, entryDate: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="ledger-description">Description</label><Input id="ledger-description" maxLength={500} value={ledger.description} onChange={(event) => setLedger({ ...ledger, description: event.target.value })} /></div>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setLedgerModal(false)}>Cancel</Button><Button onClick={saveLedger} disabled={saving}>{saving ? 'Saving…' : 'Add entry'}</Button></div>
        </Modal>
      )}
    </div>
  );
}
