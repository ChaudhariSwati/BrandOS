import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listAssets, deleteAsset, renderCard, renderPdf, downloadAsset, downloadFromUrl } from '../api/assets';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Input, Modal, Select, Skeleton, Table, Tabs } from '../components/ui/Primitives';

const typeLabels = {
  card: 'Business card',
  letterhead: 'Letterhead',
  invoice: 'Invoice',
  'credit-note': 'Credit note',
  quotation: 'Quotation',
  'sales-order': 'Sales order',
  'delivery-challan': 'Delivery challan',
  'purchase-order': 'Purchase order',
};

function AssetPreview({ asset, large = false }) {
  const accent = asset.brandKit?.colors?.[0] || 'var(--accent)';
  const title = asset.name || typeLabels[asset.type] || 'Untitled asset';

  return (
    <div
      className={`asset-preview${large ? ' asset-preview-large' : ''}`}
      style={{ '--asset-accent': accent }}
      aria-label={`${typeLabels[asset.type] || 'Asset'} preview`}
    >
      {asset.type === 'card' && asset.exportUrl ? (
        <img src={asset.exportUrl} alt={`${title} preview`} loading="lazy" />
      ) : (
        <div className={`asset-preview-paper asset-preview-${asset.type}`}>
          {asset.brandKit?.logoUrl && <img className="asset-preview-logo" src={asset.brandKit.logoUrl} alt="" loading="lazy" />}
          <span className="asset-preview-type">{typeLabels[asset.type] || asset.type}</span>
          <strong>{title}</strong>
          {asset.type === 'invoice' && <span className="asset-preview-detail">{asset.data?.invoiceData?.invoiceNumber || 'GST invoice'} · {asset.data?.invoiceData?.reversedByCreditNote ? 'reversed' : asset.data?.invoiceData?.paymentStatus || 'unpaid'} · {asset.brandKit?.name || 'your brand kit'}</span>}
          {asset.type === 'credit-note' && <span className="asset-preview-detail">{asset.data?.invoiceData?.creditNoteNumber} · For {asset.data?.invoiceData?.originalInvoiceNumber || 'invoice'}</span>}
          {asset.type === 'quotation' && <span className="asset-preview-detail">{asset.data?.quoteData?.customerName || 'Customer'} · {asset.data?.quoteData?.status || 'Draft'}</span>}
          {asset.type === 'sales-order' && <span className="asset-preview-detail">{asset.data?.quoteData?.customerName || 'Customer'} · Sales order</span>}
          {asset.type === 'delivery-challan' && <span className="asset-preview-detail">{asset.data?.deliveryChallan?.recipientName || 'Recipient'} · {asset.data?.deliveryChallan?.issueDate || 'Goods movement'}</span>}
          {asset.type === 'purchase-order' && <span className="asset-preview-detail">{asset.data?.purchaseOrder?.vendorName || 'Vendor'} · {asset.data?.purchaseOrder?.status || 'draft'}</span>}
          {asset.type === 'letterhead' && <span className="asset-preview-detail">Company letterhead · A4</span>}
          {asset.type === 'card' && <span className="asset-preview-detail">{asset.brandKit?.name || 'BrandOS'}</span>}
        </div>
      )}
    </div>
  );
}

export default function Assets() {
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [assets, setAssets] = useState([]);
  const [brandKitFilter, setBrandKitFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortBy, setSortBy] = useState('updated');
  const [view, setView] = useState('grid');
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [previewing, setPreviewing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await listAssets();
      setAssets(Array.isArray(data) ? data : (data.items || []));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to load assets. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim().toLowerCase()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  const brandKits = useMemo(() => {
    const kits = new Map();
    assets.forEach((asset) => {
      if (asset.brandKit?._id) kits.set(asset.brandKit._id, asset.brandKit.name);
    });
    return Array.from(kits, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const result = assets.filter((asset) => {
      if (typeFilter && asset.type !== typeFilter) return false;
      if (brandKitFilter && asset.brandKit?._id !== brandKitFilter) return false;
      if (!debouncedQuery) return true;
      const searchable = [
        asset.name,
        asset.type,
        asset.brandKit?.name,
        asset.createdBy?.name,
      ].filter(Boolean).join(' ').toLowerCase();
      return searchable.includes(debouncedQuery);
    });

    return result.sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      const field = sortBy === 'created' ? 'createdAt' : 'updatedAt';
      return new Date(b[field] || 0) - new Date(a[field] || 0);
    });
  }, [assets, brandKitFilter, debouncedQuery, sortBy, typeFilter]);

  useEffect(() => {
    const visibleIds = new Set(filteredAssets.map((asset) => asset._id));
    setSelectedIds((current) => current.filter((id) => visibleIds.has(id)));
  }, [filteredAssets]);

  const handleSelect = (id) => {
    if (assets.some((asset) => asset._id === id && asset.type === 'credit-note')) return;
    setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  };

  const handleSelectVisible = (checked) => {
    setSelectedIds((current) => {
      const visible = new Set(filteredAssets.filter((asset) => asset.type !== 'credit-note').map((asset) => asset._id));
      const keep = current.filter((id) => !visible.has(id));
      return checked ? [...keep, ...visible] : keep;
    });
  };

  const handleDelete = async () => {
    if (!confirming) return;
    setDeleting(true);
    const count = confirming.ids.length;
    let deleteError = '';
    try {
      await Promise.all(confirming.ids.map((id) => deleteAsset(id)));
      setSelectedIds((current) => current.filter((id) => !confirming.ids.includes(id)));
      setConfirming(null);
      showToast(count === 1 ? 'Asset deleted.' : `${count} assets deleted.`, 'success');
    } catch (requestError) {
      deleteError = requestError.response?.data?.message || 'Some assets could not be deleted. The list has been refreshed.';
      setConfirming(null);
    } finally {
      setDeleting(false);
      await load();
      if (deleteError) {
        setError(deleteError);
        showToast(deleteError, 'error');
      }
    }
  };

  const handleExport = async (asset) => {
    setExporting(asset._id);
    setError('');
    try {
      if (asset.type === 'card') {
        const res = await renderCard(asset._id);
        if (res.data.exportUrl) {
          await downloadFromUrl(res.data.exportUrl, `${asset.name}.png`);
        } else {
          throw new Error(res.data?.note || 'Card export not available');
        }
      } else {
        try {
          await downloadAsset(asset._id, `${asset.name}.pdf`);
        } catch (downloadErr) {
          const res = await renderPdf(asset._id);
          if (res.data.exportUrl) {
            await downloadFromUrl(res.data.exportUrl, `${asset.name}.pdf`);
          } else if (res.data.downloadUrl) {
            await downloadAsset(asset._id, `${asset.name}.pdf`);
          } else {
            throw new Error(res.data?.note || downloadErr.message || 'Export failed');
          }
        }
      }
      showToast(`${asset.name} exported successfully.`, 'success');
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const requestDelete = (ids) => {
    setConfirming({
      ids,
      title: ids.length === 1 ? 'Delete this asset?' : `Delete ${ids.length} assets?`,
      message: ids.length === 1
        ? 'This asset will be permanently removed from your workspace.'
        : 'These assets will be permanently removed from your workspace.',
    });
  };

  const selectableAssets = filteredAssets.filter((asset) => asset.type !== 'credit-note');
  const allVisibleSelected = selectableAssets.length > 0 && selectableAssets.every((asset) => selectedIds.includes(asset._id));
  const hasFilters = Boolean(query || typeFilter || brandKitFilter);

  return (
    <div className="assets-page">
      <header className="page-header assets-heading">
        <div>
          <p className="eyebrow">Your library</p>
          <h1 className="page-title">Assets</h1>
          <p className="assets-subtitle">Find, preview, and export your branded documents.</p>
        </div>
        <div className="flex gap-8">
          <Link to="/assets/delivery-challan/new" className="btn btn-secondary">＋ Delivery challan</Link>
          <Link to="/assets/purchase-order/new" className="btn btn-secondary">＋ Purchase order</Link>
          <Link to="/assets/quotation/new" className="btn btn-secondary">＋ New quotation</Link>
          <Link to="/assets/card/new?template=business" className="btn btn-primary">＋ New asset</Link>
        </div>
      </header>

      <section className="assets-toolbar" aria-label="Asset filters and view options">
        <Input
          id="asset-search"
          className="assets-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, type, or brand kit"
          aria-label="Search assets"
        />
        <Select className="assets-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by asset type">
          <option value="">All types</option>
          <option value="card">Business cards</option>
          <option value="letterhead">Letterheads</option>
          <option value="invoice">Invoices</option>
          <option value="credit-note">Credit notes</option>
          <option value="quotation">Quotations</option>
          <option value="sales-order">Sales orders</option>
          <option value="delivery-challan">Delivery challans</option>
          <option value="purchase-order">Purchase orders</option>
        </Select>
        <Select className="assets-filter" value={brandKitFilter} onChange={(event) => setBrandKitFilter(event.target.value)} aria-label="Filter by brand kit">
          <option value="">All brand kits</option>
          {brandKits.map((kit) => <option key={kit.id} value={kit.id}>{kit.name}</option>)}
        </Select>
        <Select className="assets-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort assets">
          <option value="updated">Recently updated</option>
          <option value="created">Recently created</option>
          <option value="name">Name A–Z</option>
        </Select>
        <Tabs
          label="Asset layout"
          value={view}
          onChange={setView}
          tabs={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]}
        />
      </section>

      {error && (
        <div className="error assets-error" role="alert">
          <span>{error}</span>
          <Button size="sm" onClick={load}>Try again</Button>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="bulk-toolbar" role="region" aria-label="Bulk asset actions">
          <span><strong>{selectedIds.length}</strong> selected</span>
          <Button size="sm" variant="primary" disabled={Boolean(exporting)} onClick={async () => {
            for (const asset of assets.filter((item) => selectedIds.includes(item._id))) await handleExport(asset);
          }}>Export selected</Button>
          <Button variant="danger" size="sm" onClick={() => requestDelete(selectedIds)}>Delete selected</Button>
        </div>
      )}

      {loading ? (
        <div className={`assets-grid${view === 'list' ? ' assets-list-view' : ''}`} aria-label="Loading assets">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="card asset-card-skeleton" key={index}><Skeleton height={150} /><Skeleton height={20} width="70%" /><Skeleton height={14} width="45%" /></div>
          ))}
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          title="No assets yet"
          description="Create a card, letterhead, quotation, delivery challan, or invoice to get started."
          action={<div className="flex gap-8 assets-empty-actions"><Link to="/assets/card/new?template=business" className="btn btn-primary">New business card</Link><Link to="/editor/letterhead" className="btn btn-secondary">New letterhead</Link><Link to="/assets/quotation/new" className="btn btn-secondary">New quotation</Link><Link to="/assets/delivery-challan/new" className="btn btn-secondary">New delivery challan</Link><Link to="/assets/invoice/new" className="btn btn-secondary">New invoice</Link></div>}
          className="assets-empty"
        />
      ) : filteredAssets.length === 0 ? (
        <EmptyState
          title="No matching assets"
          description="Try a different search or clear one of the filters."
          action={<Button onClick={() => { setQuery(''); setTypeFilter(''); setBrandKitFilter(''); }}>Clear filters</Button>}
          className="assets-empty"
        />
      ) : view === 'list' ? (
        <div className="card assets-table-card">
          <Table className="assets-table">
            <thead>
              <tr>
                <th scope="col"><input type="checkbox" checked={allVisibleSelected} onChange={(event) => handleSelectVisible(event.target.checked)} disabled={selectableAssets.length === 0} aria-label="Select all visible assets" /></th>
                <th scope="col">Asset</th>
                <th scope="col">Type</th>
                <th scope="col">Brand kit</th>
                <th scope="col">Created by</th>
                <th scope="col">Updated</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map((asset) => (
                <tr key={asset._id}>
                  <td data-label="Select"><input type="checkbox" checked={selectedIds.includes(asset._id)} onChange={() => handleSelect(asset._id)} disabled={asset.type === 'credit-note'} aria-label={`Select ${asset.name}`} /></td>
                  <td data-label="Asset"><button className="asset-name-button" onClick={() => setPreviewing(asset)}>{asset.name}</button></td>
                  <td data-label="Type"><Badge>{typeLabels[asset.type] || asset.type}</Badge></td>
                  <td data-label="Brand kit">{asset.brandKit?.name || '—'}</td>
                  <td data-label="Created by">{asset.createdBy?.name || '—'}</td>
                  <td data-label="Updated"><time dateTime={asset.updatedAt}>{new Date(asset.updatedAt).toLocaleDateString()}</time></td>
                  <td data-label="Actions">
                    <div className="asset-actions">
                      {asset.type === 'credit-note'
                        ? <Button size="sm" onClick={() => navigate(`/assets/invoice/${asset.data?.invoiceData?.originalInvoiceId}`)}>View invoice</Button>
                        : <Button size="sm" onClick={() => navigate(`/assets/${asset.type}/${asset._id}`)}>Edit</Button>}
                      <Button variant="primary" size="sm" disabled={exporting === asset._id} onClick={() => handleExport(asset)}>{exporting === asset._id ? 'Exporting…' : 'Export'}</Button>
                      {asset.type !== 'credit-note' && <Button variant="danger" size="sm" onClick={() => requestDelete([asset._id])}>Delete</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : (
        <div className="assets-grid">
          {filteredAssets.map((asset) => (
            <article className="card asset-card" key={asset._id}>
              <label className="asset-select">
                <input type="checkbox" checked={selectedIds.includes(asset._id)} onChange={() => handleSelect(asset._id)} disabled={asset.type === 'credit-note'} aria-label={`Select ${asset.name}`} />
                <span>Select</span>
              </label>
              <button className="asset-preview-button" onClick={() => setPreviewing(asset)} aria-label={`Preview ${asset.name}`}>
                <AssetPreview asset={asset} />
              </button>
              <div className="asset-card-body">
                <div className="asset-card-title-row">
                  <h2 title={asset.name}>{asset.name}</h2>
                  <Badge>{typeLabels[asset.type] || asset.type}</Badge>
                </div>
                <p className="asset-card-meta">{asset.brandKit?.name || 'No brand kit'}<span aria-hidden="true"> · </span><time dateTime={asset.updatedAt}>{new Date(asset.updatedAt).toLocaleDateString()}</time></p>
                <div className="asset-card-actions">
                  {asset.type === 'credit-note'
                    ? <Button size="sm" onClick={() => navigate(`/assets/invoice/${asset.data?.invoiceData?.originalInvoiceId}`)}>View invoice</Button>
                    : <Button size="sm" onClick={() => navigate(`/assets/${asset.type}/${asset._id}`)}>Edit</Button>}
                  <Button variant="primary" size="sm" disabled={exporting === asset._id} onClick={() => handleExport(asset)}>{exporting === asset._id ? 'Exporting…' : 'Export'}</Button>
                  {asset.type !== 'credit-note' && <Button variant="danger" size="sm" onClick={() => requestDelete([asset._id])} aria-label={`Delete ${asset.name}`}>×</Button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && filteredAssets.length > 0 && (
        <div className="assets-results-count" aria-live="polite">
          Showing {filteredAssets.length} of {assets.length} {assets.length === 1 ? 'asset' : 'assets'}
          {hasFilters && <button className="text-link" onClick={() => { setQuery(''); setTypeFilter(''); setBrandKitFilter(''); }}>Clear filters</button>}
        </div>
      )}

      {confirming && (
        <Modal title={confirming.title} onClose={() => !deleting && setConfirming(null)} className="confirm-dialog">
          <p>{confirming.message}</p>
          <div className="modal-actions">
            <Button onClick={() => setConfirming(null)} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete permanently'}</Button>
          </div>
        </Modal>
      )}

      {previewing && (
        <Modal title={previewing.name} onClose={() => setPreviewing(null)} className="asset-preview-dialog">
          <AssetPreview asset={previewing} large />
          <p className="asset-preview-caption">{typeLabels[previewing.type] || previewing.type} · {previewing.brandKit?.name || 'No brand kit'}</p>
          <div className="modal-actions">
            <Button onClick={() => setPreviewing(null)}>Close</Button>
            {previewing.type === 'credit-note'
              ? <Button variant="primary" onClick={() => { setPreviewing(null); navigate(`/assets/invoice/${previewing.data?.invoiceData?.originalInvoiceId}`); }}>View source invoice</Button>
              : <Button variant="primary" onClick={() => { setPreviewing(null); navigate(`/assets/${previewing.type}/${previewing._id}`); }}>Edit asset</Button>}
          </div>
        </Modal>
      )}
    </div>
  );
}
