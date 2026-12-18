import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAssets } from '../../api/assets';
import { Modal, Skeleton } from '../ui/Primitives';

const destinations = [
  { label: 'Dashboard', path: '/', keywords: 'home overview' },
  { label: 'Brand kits', path: '/brandkits', keywords: 'colors logo fonts' },
  { label: 'Assets', path: '/assets', keywords: 'documents cards invoices' },
  { label: 'Inventory', path: '/inventory', keywords: 'stock sku warehouse reorder products' },
  { label: 'Customers and vendors', path: '/crm', keywords: 'crm contacts parties gstin ledger' },
  { label: 'Workflow automation', path: '/workflows', keywords: 'rules audit approval automation' },
  { label: 'Reports', path: '/reports', keywords: 'sales gstr gst stock valuation receivables csv' },
  { label: 'HR documents', path: '/hr-documents', keywords: 'employee offer appointment experience nda internship certificate' },
  { label: 'Organization', path: '/org', keywords: 'team settings members' },
  { label: 'Create a brand kit', path: '/brandkits/new', keywords: 'new brand' },
  { label: 'Create a business card', path: '/assets/card/new?template=business', keywords: 'new card' },
  { label: 'Create a letterhead', path: '/editor/letterhead', keywords: 'new document' },
  { label: 'Create an invoice', path: '/assets/invoice/new', keywords: 'new gst invoice' },
  { label: 'Create a quotation', path: '/assets/quotation/new', keywords: 'new sales quote quotation maker' },
];

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setQuery('');
    setError('');
    setLoading(true);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    listAssets()
      .then(({ data }) => { if (active) setAssets(Array.isArray(data) ? data : (data.items || [])); })
      .catch(() => { if (active) setError('Workspace search is unavailable. Please try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const links = destinations.map((item) => ({ ...item, kind: 'Page' }));
    const assetResults = assets.map((asset) => ({
      label: asset.name,
      path: `/assets/${asset.type}/${asset._id}`,
      keywords: `${asset.type} ${asset.brandKit?.name || ''}`,
      kind: `${asset.type} asset`,
    }));
    return [...links, ...assetResults]
      .filter((item) => !normalized || `${item.label} ${item.kind} ${item.keywords}`.toLowerCase().includes(normalized))
      .slice(0, 10);
  }, [assets, query]);

  useEffect(() => setActiveIndex(0), [query]);

  const goTo = (path) => {
    navigate(path);
    onClose();
  };

  const handleKeyDown = (event) => {
    if (!results.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      goTo(results[activeIndex].path);
    }
  };

  if (!open) return null;

  return (
    <Modal title="Search your workspace" onClose={onClose} className="command-dialog">
      <div className="command-input-wrap">
        <span aria-hidden="true">⌕</span>
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search pages and assets..."
          aria-label="Search pages and assets"
          className="command-input"
        />
        <kbd>ESC</kbd>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="command-results" role="listbox" aria-label="Search results">
        {loading && <><Skeleton height={48} /><Skeleton height={48} /><Skeleton height={48} /></>}
        {!loading && results.map((item, index) => (
          <button
            type="button"
            role="option"
            aria-selected={activeIndex === index}
            className={`command-result${activeIndex === index ? ' active' : ''}`}
            key={`${item.kind}-${item.path}`}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => goTo(item.path)}
          >
            <span className="command-result-icon" aria-hidden="true">{item.kind === 'Page' ? '↗' : '▧'}</span>
            <span>{item.label}</span>
            <small>{item.kind}</small>
          </button>
        ))}
        {!loading && !results.length && <p className="command-empty">No matching pages or assets.</p>}
      </div>
      <div className="command-hint"><span>↑↓ navigate</span><span>↵ open</span><span>Esc close</span></div>
    </Modal>
  );
}
