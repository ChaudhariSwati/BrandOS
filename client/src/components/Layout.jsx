import { useEffect, useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CommandPalette from './layout/CommandPalette';

const navigation = [
  { to: '/', label: 'Dashboard', icon: '⬡', end: true },
  { to: '/brandkits', label: 'Brand Kits', icon: '🎨' },
  { to: '/assets', label: 'Assets', icon: '📦' },
  { to: '/inventory', label: 'Inventory', icon: '▦' },
  { to: '/crm', label: 'Contacts', icon: '◎' },
  { to: '/workflows', label: 'Automation', icon: '⚡' },
  { to: '/reports', label: 'Reports', icon: '▥' },
  { to: '/hr-documents', label: 'HR Docs', icon: '🗂️' },
  { to: '/org', label: 'Organization', icon: '⚙️' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [commandOpen, setCommandOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('brandos-theme') === 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('brandos-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">Brand<span>OS</span></div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <span aria-hidden="true">{item.icon}</span><span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            {user?.name}<br />
            <span style={{ fontSize: 11, color: '#666' }}>{user?.role?.toUpperCase()} · {user?.email}</span>
          </div>
          <button className="logout-btn" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="main-content">
        <div className="app-topbar">
          <button className="workspace-search" onClick={() => setCommandOpen(true)} aria-label="Search workspace (Control K)">
            <span aria-hidden="true">⌕</span>
            <span>Search your workspace</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDarkMode((current) => !current)}
            aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
            aria-pressed={darkMode}
          >
            {darkMode ? '☀ Light' : '◐ Dark'}
          </button>
        </div>
        <Outlet />
      </main>
      <nav className="mobile-nav" aria-label="Main navigation">
        {navigation.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `mobile-nav-link${isActive ? ' active' : ''}`}>
            <span aria-hidden="true">{item.icon}</span><span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
