import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  FileText,
  ShieldCheck,
  Activity,
  CreditCard,
  Settings,
  UserCircle,
  Bell,
  LogOut,
  Menu,
  X,
  Building2,
  ExternalLink,
} from 'lucide-react';
import { useTenantTheme } from '../context/TenantThemeContext';
import { useAuth } from '../context/AuthContext';
import { buildTenantUrl } from '../utils/tenant';
import BrandLogo from '../components/BrandLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'reports:read' },
  { to: '/employees', label: 'Employees', icon: Briefcase, permission: 'users:read' },
  { to: '/documents', label: 'Documents', icon: FileText, permission: 'reports:read' },
  { to: '/users', label: 'Users', icon: Users, permission: 'users:read' },
  { to: '/roles', label: 'Roles & Permissions', icon: ShieldCheck, permission: 'roles:read' },
  { to: '/usage', label: 'API Usage', icon: Activity, permission: 'usage:read' },
  { to: '/billing', label: 'Billing', icon: CreditCard, permission: 'billing:read' },
  { to: '/settings', label: 'Settings', icon: Settings, permission: 'settings:read' },
  { to: '/profile', label: 'Profile', icon: UserCircle, permission: null },
];

function DashboardLayout() {
  const { tenant, branding, subdomain } = useTenantTheme();
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotif, setShowNotif] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <BrandLogo logo={branding.logo} companyName={branding.companyName} size={36} />
          <div className="sidebar-brand-text">
            <strong>{branding.companyName}</strong>
            <span>TenantOS Workspace</span>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {visibleNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="tenant-pill">
            <Building2 size={14} />
            <span>{subdomain}.tenantos</span>
          </div>
          <a
            className="tenant-switch-link"
            href={buildTenantUrl(subdomain === 'abc' ? 'xyz' : 'abc', '/login')}
          >
            <span>Switch to {subdomain === 'abc' ? 'XYZ Tech' : 'ABC Corp'}</span>
            <ExternalLink size={12} />
          </a>
          <button type="button" className="nav-item nav-logout" onClick={handleLogout}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-tenant">
              <span className="topbar-company">{branding.companyName}</span>
              <span className="topbar-plan">
                {(tenant?.subscription?.planId || 'starter').toUpperCase()} PLAN
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowNotif((prev) => !prev)}
                aria-label="Notifications"
              >
                <Bell size={18} />
              </button>
              {showNotif && (
                <div className="dropdown-card">
                  <div className="dropdown-title">Workspace Notifications</div>
                  <p className="muted-text text-sm">
                    Tenant isolation active for <strong>{subdomain}</strong>. API usage tracking is
                    running normally.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              className="user-chip"
              onClick={() => navigate('/profile')}
              title="Open profile"
            >
              <div className="avatar-circle">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</div>
              <div className="user-chip-text">
                <span className="user-chip-name">{user?.name}</span>
                <span className="user-chip-role">{user?.role?.roleName || 'Member'}</span>
              </div>
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
