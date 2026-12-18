import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { acceptInvite } from '../api/orgs';
import { useAuth } from '../context/AuthContext';

export default function OrganizationInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    let active = true;
    acceptInvite(token).then(() => {
      if (!active) return;
      setAccepted(true);
      showToast('Organization invite accepted.', 'success');
      window.setTimeout(() => navigate('/org', { replace: true }), 600);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'This invite is invalid or has expired.');
    });
    return () => { active = false; };
  }, [token, navigate, showToast]);

  return (
    <div className="card" style={{ maxWidth: 520, margin: '80px auto' }}>
      <h1 className="page-title">Organization invite</h1>
      {accepted ? <p role="status">Invite accepted. Redirecting…</p> : error ? <p className="error" role="alert">{error}</p> : <p role="status">Accepting your invitation…</p>}
      {error && <button className="btn btn-secondary" onClick={() => navigate('/org')}>Back to organization</button>}
    </div>
  );
}
