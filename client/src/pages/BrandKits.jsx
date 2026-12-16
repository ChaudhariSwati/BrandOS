import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listBrandKits, deleteBrandKit, setActiveKit } from '../api/brandkits';
import { useAuth } from '../context/AuthContext';
import { Button, Modal, Skeleton } from '../components/ui/Primitives';

export default function BrandKits() {
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [kits, setKits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    setError('');
    setLoading(true);
    listBrandKits()
      .then(({ data }) => setKits(data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Failed to load brand kits.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!confirming) return;
    setDeleting(true);
    try {
      await deleteBrandKit(confirming._id);
      setConfirming(null);
      showToast('Brand kit deleted.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Brand kit could not be deleted.');
      setConfirming(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSetActive = async (id) => {
    try {
      await setActiveKit(id);
      showToast('Active brand kit updated.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to set the active brand kit.');
    }
  };

  if (loading) {
    return (
      <div className="grid-2" aria-label="Loading brand kits">
        {Array.from({ length: 2 }, (_, index) => (
          <div className="card" key={index}><Skeleton height={24} width="45%" /><Skeleton height={90} /><Skeleton height={36} width="65%" /></div>
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Brand Kits</h1>
        <Link to="/brandkits/new" className="btn btn-primary">+ New Kit</Link>
      </div>
      {error && <div className="error" role="alert">{error}</div>}

      {kits.length === 0 ? (
        <div className="empty-state">
          <h3>No brand kits yet</h3>
          <p>Create your first brand kit to define colors, fonts, and logo.</p>
          <Link to="/brandkits/new" className="btn btn-primary">Create Brand Kit</Link>
        </div>
      ) : (
        <div className="grid-2">
          {kits.map((kit) => (
            <div className="card" key={kit._id}>
              <div className="card-header">
                <h3 className="card-title">{kit.name}</h3>
                <span className={`badge ${kit._id === kits[0]?._id ? 'badge-pro' : 'badge-free'}`}>
                  v{kit.version}
                </span>
              </div>

              <div style={{ marginBottom: 12 }}>
                <div className="color-picker-group" style={{ marginBottom: 8 }}>
                  {kit.colors?.map((c, i) => (
                    <div key={i} className="color-swatch" title={c} style={{ background: c }} />
                  ))}
                </div>
                <div style={{ fontSize: 13, color: 'var(--gray-dark)' }}>
                  Heading: {kit.fonts?.heading} · Body: {kit.fonts?.body}
                </div>
                {kit.logoUrl && (
                  <img src={kit.logoUrl} alt="logo" style={{ maxHeight: 40, marginTop: 8 }} />
                )}
              </div>

              <div className="item-actions">
                <Button size="sm" onClick={() => navigate(`/brandkits/${kit._id}`)}>Edit</Button>
                <Button size="sm" variant="primary" onClick={() => handleSetActive(kit._id)}>Set Active</Button>
                <Button size="sm" variant="danger" onClick={() => setConfirming(kit)}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {confirming && (
        <Modal title="Delete this brand kit?" onClose={() => !deleting && setConfirming(null)} className="confirm-dialog">
          <p>“{confirming.name}” will be permanently removed. Assets already created with this kit will remain in your workspace.</p>
          <div className="modal-actions">
            <Button onClick={() => setConfirming(null)} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete permanently'}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
