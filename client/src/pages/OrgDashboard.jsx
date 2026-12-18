import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { getCurrentOrg, updateOrg, getMembers, inviteMember, getInvites, revokeInvite, updateMemberRole, getStats } from '../api/orgs';
import { INDIAN_STATES } from '../data/indiaStates';

export default function OrgDashboard() {
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState(null);
  const [orgName, setOrgName] = useState('');
  const [sellerStateCode, setSellerStateCode] = useState('');
  const [sellerGstin, setSellerGstin] = useState('');
  const [sellerUpiId, setSellerUpiId] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('member');
  const [invites, setInvites] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    getCurrentOrg().then(({ data }) => {
      setOrg(data);
      setOrgName(data.name);
      setSellerStateCode(data.sellerStateCode || '');
      setSellerGstin(data.sellerGstin || '');
      setSellerUpiId(data.sellerUpiId || '');
    });
    getMembers().then(({ data }) => setMembers(data));
    getInvites().then(({ data }) => setInvites(data)).catch(() => setInvites([]));
    getStats().then(({ data }) => setStats(data));
  }, []);

  const handleUpdateOrg = async () => {
    setSaving(true); setError('');
    try {
      const { data } = await updateOrg({ name: orgName, sellerStateCode, sellerGstin, sellerUpiId });
      setOrg(data);
      setMsg('Organization updated');
    } catch (err) {
      setError(err.response?.data?.message || 'Update failed');
    } finally { setSaving(false); }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await inviteMember({ email: newEmail, role: newRole });
      setNewEmail('');
      setMsg('Email invite sent');
      const { data: pendingInvites } = await getInvites();
      setInvites(pendingInvites);
      const { data } = await getMembers();
      setMembers(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add member');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Organization</h1>
        <span className={`badge ${org?.tier === 'pro' ? 'badge-pro' : 'badge-free'}`}>{org?.tier?.toUpperCase()}</span>
      </div>
      {error && <div className="error">{error}</div>}
      {msg && <div style={{ background: '#d4edda', border: '3px solid #155724', padding: '12px 16px', marginBottom: 16, fontWeight: 600 }}>{msg}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h3 className="card-title">Settings</h3></div>
          <div className="form-group">
            <label className="form-label">Organization Name</label>
            <input className="form-input" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="seller-state">Registered state</label>
            <select id="seller-state" className="form-input" value={sellerStateCode} onChange={(e) => setSellerStateCode(e.target.value)}>
              <option value="">Select state</option>
              {INDIAN_STATES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="seller-gstin">Organization GSTIN</label>
            <input id="seller-gstin" className="form-input" value={sellerGstin} onChange={(e) => setSellerGstin(e.target.value.toUpperCase())} placeholder="27AAAAA0000A1Z5" maxLength={15} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="seller-upi-id">UPI ID for invoice payments</label>
            <input id="seller-upi-id" className="form-input" value={sellerUpiId} onChange={(e) => setSellerUpiId(e.target.value.trim())} placeholder="business@bank" maxLength={320} />
          </div>
          <button className="btn btn-primary" onClick={handleUpdateOrg} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>

        {stats && (
          <div className="card">
            <div className="card-header"><h3 className="card-title">Usage</h3></div>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="stat-card" style={{ padding: 12 }}>
                <div className="stat-value" style={{ fontSize: 24 }}>{stats.totalAssets}</div>
                <div className="stat-label">Assets</div>
              </div>
              <div className="stat-card" style={{ padding: 12 }}>
                <div className="stat-value" style={{ fontSize: 24 }}>{stats.exportsThisMonth}</div>
                <div className="stat-label">Exports/Month</div>
              </div>
            </div>
            {org?.tier === 'free' && (
              <p style={{ fontSize: 12, color: 'var(--gray-dark)', marginTop: 8 }}>Free tier: 10 exports/month. Upgrade to Pro for unlimited.</p>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header"><h3 className="card-title">Team Members ({members.length})</h3></div>
        {user?.role === 'owner' && (
          <form onSubmit={handleAddMember} className="flex gap-8" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
            <input className="form-input" style={{ width: 220 }} type="email" placeholder="Invitee email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <select className="form-input" style={{ width: 140 }} value={newRole} onChange={(e) => setNewRole(e.target.value)}><option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option></select>
            <button className="btn btn-primary">Send invite</button>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m._id}>
                  <td><strong>{m.name}</strong></td>
                  <td>{m.email}</td>
                  <td>{m.role === 'owner' || user?.role !== 'owner'
                    ? <span className={`badge ${m.role === 'owner' ? 'badge-owner' : 'badge-member'}`}>{m.role}</span>
                    : <select className="form-input" value={m.role} onChange={async (event) => {
                        try {
                          await updateMemberRole(m._id, event.target.value);
                          setMsg('Member role updated');
                          const { data } = await getMembers();
                          setMembers(data);
                        } catch (err) {
                          setError(err.response?.data?.message || 'Could not update role');
                        }
                      }}><option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option></select>}</td>
                  <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {user?.role === 'owner' && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="card-header"><h3 className="card-title">Pending invites ({invites.length})</h3></div>
          {invites.length === 0 ? <p>No pending invitations.</p> : (
            <div className="table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Expires</th><th /></tr></thead><tbody>
              {invites.map((invite) => (
                <tr key={invite._id}><td>{invite.email}</td><td><span className="badge">{invite.role}</span></td><td>{new Date(invite.expiresAt).toLocaleDateString()}</td><td><button className="btn btn-sm btn-danger" onClick={async () => {
                  try {
                    await revokeInvite(invite._id);
                    setInvites((current) => current.filter((item) => item._id !== invite._id));
                    setMsg('Invite revoked');
                  } catch (err) {
                    setError(err.response?.data?.message || 'Could not revoke invite');
                  }
                }}>Revoke</button></td></tr>
              ))}
            </tbody></table></div>
          )}
        </div>
      )}
    </div>
  );
}
