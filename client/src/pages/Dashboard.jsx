import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStats } from '../api/orgs';
import { listAssets } from '../api/assets';
import { listBrandKits } from '../api/brandkits';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Skeleton } from '../components/ui/Primitives';

const quickActions = [
  { title: 'New Brand Kit', detail: 'Set your colors, fonts, and logo', icon: '🎨', to: '/brandkits/new' },
  { title: 'Business Card', detail: 'Create a branded contact card', icon: '🪪', to: '/assets/card/new?template=business' },
  { title: 'Letterhead', detail: 'Start a company document', icon: '📝', to: '/editor/letterhead' },
  { title: 'GST Invoice', detail: 'Create a GST-ready invoice', icon: '📄', to: '/assets/invoice/new' },
];

function monthLabel(value) {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short' });
}

function DashboardSkeleton() {
  return (
    <>
      <div className="grid-4 dashboard-stats">
        {Array.from({ length: 4 }, (_, index) => <div className="card stat-card" key={index}><Skeleton height={38} width={90} /><Skeleton height={14} width={110} /></div>)}
      </div>
      <div className="dashboard-panels"><div className="card"><Skeleton height={230} /></div><div className="card"><Skeleton height={230} /></div></div>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [assets, setAssets] = useState([]);
  const [brandKits, setBrandKits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([getStats(), listAssets(), listBrandKits()])
      .then(([statsResponse, assetsResponse, kitsResponse]) => {
        if (!active) return;
        setStats(statsResponse.data);
        setAssets(Array.isArray(assetsResponse.data) ? assetsResponse.data : (assetsResponse.data.items || []));
        setBrandKits(kitsResponse.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  const exportsByMonth = stats?.exportsOverTime || [];
  const maxExports = Math.max(1, ...exportsByMonth.map((month) => month.count));
  const assetTypes = stats?.assetTypes || [];
  const maxTypeCount = Math.max(1, ...assetTypes.map((type) => type.count));
  const recentActivities = [
    ...(stats?.recentExports || []).map((item) => ({
      id: `export-${item._id}`,
      title: `Exported ${item.asset?.name || 'an asset'}`,
      detail: `${item.asset?.type || 'Asset'} · ${item.user?.name || 'Team member'}`,
      date: item.createdAt,
      icon: '⇩',
    })),
    ...assets.slice(0, 5).map((asset) => ({
      id: `asset-${asset._id}`,
      title: asset.name,
      detail: `${asset.type} · Updated`,
      date: asset.updatedAt,
      icon: '▧',
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);
  const checklist = [
    { label: 'Create your brand kit', to: '/brandkits/new', done: brandKits.length > 0 },
    { label: 'Make your first branded asset', to: '/assets', done: assets.length > 0 },
    { label: 'Export a finished asset', to: '/assets', done: (stats?.exportsThisMonth || 0) > 0 },
    { label: 'Invite a teammate', to: '/org', done: (stats?.memberCount || 0) > 1 },
  ];

  return (
    <div className="dashboard-page">
      <header className="page-header dashboard-heading">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h1 className="page-title">Good to see you, {user?.name?.split(' ')[0] || 'there'}.</h1>
          <p className="dashboard-subtitle">A clear view of your brand assets and team activity.</p>
        </div>
        <Badge tone={user?.role === 'owner' ? 'accent' : 'neutral'}>{user?.role || 'member'}</Badge>
      </header>

      {error && (
        <div className="error dashboard-error" role="alert">
          <span>{error}</span>
          <Button size="sm" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>
        </div>
      )}

      {loading ? <DashboardSkeleton /> : stats && (
        <>
          <section className="grid-4 dashboard-stats" aria-label="Workspace statistics">
            <div className="card stat-card"><div className="stat-value">{stats.totalAssets ?? 0}</div><div className="stat-label">Total assets</div></div>
            <div className="card stat-card"><div className="stat-value">{stats.exportsThisMonth ?? 0}</div><div className="stat-label">Exports this month</div></div>
            <div className="card stat-card"><div className="stat-value">{stats.memberCount ?? 0}</div><div className="stat-label">Team members</div></div>
            <div className="card stat-card"><div className="stat-value">{brandKits.length}</div><div className="stat-label">Brand kits</div></div>
          </section>

          <section className="dashboard-panels" aria-label="Workspace activity charts">
            <div className="card dashboard-chart">
              <div className="card-header"><div><p className="eyebrow">Last six months</p><h2 className="card-title">Exports over time</h2></div><Badge>{exportsByMonth.reduce((sum, item) => sum + item.count, 0)} exports</Badge></div>
              {exportsByMonth.some((item) => item.count > 0) ? (
                <div className="bar-chart" role="img" aria-label="Monthly number of asset exports over the last six months">
                  {exportsByMonth.map((item) => (
                    <div className="bar-chart-column" key={item.month}>
                      <span className="bar-chart-count">{item.count}</span>
                      <div className="bar-chart-track"><span className="bar-chart-bar" style={{ height: `${Math.max(4, (item.count / maxExports) * 100)}%` }} /></div>
                      <span className="bar-chart-label">{monthLabel(item.month)}</span>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No exports yet" description="Export an asset to start building your activity history." action={<Link className="btn btn-secondary btn-sm" to="/assets">Browse assets</Link>} />}
            </div>

            <div className="card dashboard-chart">
              <div className="card-header"><div><p className="eyebrow">Your library</p><h2 className="card-title">Assets by type</h2></div><Badge>{stats.totalAssets ?? 0} total</Badge></div>
              {assetTypes.length ? (
                <div className="type-chart">
                  {assetTypes.map((item) => (
                    <div className="type-chart-row" key={item._id}>
                      <div className="type-chart-heading"><span>{item._id}</span><strong>{item.count}</strong></div>
                      <div className="type-chart-track"><span style={{ width: `${(item.count / maxTypeCount) * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="Your library is ready" description="Create a branded asset and it will appear here." action={<Link className="btn btn-secondary btn-sm" to="/assets">View assets</Link>} />}
            </div>
          </section>
        </>
      )}

      <section className="dashboard-section">
        <div className="section-heading"><div><p className="eyebrow">Get moving</p><h2>Quick actions</h2></div></div>
        <div className="grid-4 quick-actions">
          {quickActions.map((action) => (
            <Link to={action.to} className="card quick-action-card" key={action.title}>
              <span className="quick-action-icon" aria-hidden="true">{action.icon}</span>
              <h3>{action.title}</h3>
              <p>{action.detail}</p>
              <span className="quick-action-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-panels dashboard-lower">
        <div className="card onboarding-card">
          <div className="card-header"><div><p className="eyebrow">A few simple steps</p><h2 className="card-title">Workspace checklist</h2></div><Badge tone="success">{checklist.filter((item) => item.done).length}/{checklist.length} done</Badge></div>
          <ul className="checklist">
            {checklist.map((item) => (
              <li key={item.label}>
                <span className={`checklist-mark${item.done ? ' done' : ''}`} aria-hidden="true">{item.done ? '✓' : '○'}</span>
                <Link to={item.to} className={item.done ? 'checklist-complete' : ''}>{item.label}</Link>
                {!item.done && <span className="checklist-next">Start →</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="card activity-card">
          <div className="card-header"><div><p className="eyebrow">Latest updates</p><h2 className="card-title">Recent activity</h2></div><Link to="/assets" className="text-link">View assets →</Link></div>
          {recentActivities.length ? (
            <ul className="activity-list">
              {recentActivities.map((activity) => (
                <li key={activity.id}>
                  <span className="activity-icon" aria-hidden="true">{activity.icon}</span>
                  <span className="activity-copy"><strong>{activity.title}</strong><small>{activity.detail}</small></span>
                  <time dateTime={activity.date}>{activity.date ? new Date(activity.date).toLocaleDateString() : ''}</time>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Nothing here yet" description="Your recent exports and asset updates will show up here." />}
        </div>
      </section>
    </div>
  );
}
