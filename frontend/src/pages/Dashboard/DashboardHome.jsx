import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  ShieldCheck,
  Activity,
  CreditCard,
  Gauge,
  Database,
  Crown,
  Lock,
  Globe,
  Briefcase,
  FileText,
  ArrowUpRight,
  Palette,
  Eye,
  ExternalLink,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api, { extractErrorMessage } from '../../services/api';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { useAuth } from '../../context/AuthContext';
import { buildTenantUrl, formatCurrency, formatNumber, getInitials } from '../../utils/tenant';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import BrandLogo from '../../components/BrandLogo';
import LoadingScreen from '../../components/LoadingScreen';

const ROLE_META = {
  'Super Admin': {
    badgeClass: 'role-hero-super',
    icon: Crown,
    label: 'SUPER ADMIN · PLATFORM CONTROL',
    tagline: 'Full multi-tenant visibility across every isolated MongoDB database and subscription.',
  },
  'Tenant Admin': {
    badgeClass: 'role-hero-admin',
    icon: ShieldCheck,
    label: 'TENANT ADMIN · WORKSPACE OWNER',
    tagline: 'Manage your company team, custom RBAC roles, white-label branding, and metered billing.',
  },
  Manager: {
    badgeClass: 'role-hero-manager',
    icon: Briefcase,
    label: 'MANAGER · OPERATIONS CONSOLE',
    tagline: 'Monitor active team members, company documents, and API activity for your workspace.',
  },
  Viewer: {
    badgeClass: 'role-hero-viewer',
    icon: Eye,
    label: 'VIEWER · READ-ONLY ACCESS',
    tagline: 'You have read-only access to permitted reports, directories, and internal documents.',
  },
};

function DashboardHome() {
  const { branding, subdomain, tenant } = useTenantTheme();
  const { user, hasPermission } = useAuth();
  const isPlatformAdmin = hasPermission('platform:read');
  const canManageBranding = hasPermission('settings:update');
  const canReadBilling = hasPermission('billing:read');

  const [data, setData] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [platformTenants, setPlatformTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const calls = [
          api.get('/tenant/dashboard/stats'),
          api.get('/employees').catch(() => ({ data: { data: [] } })),
          api.get('/documents').catch(() => ({ data: { data: [] } })),
        ];
        if (isPlatformAdmin) {
          calls.push(api.get('/tenant/platform/tenants').catch(() => ({ data: { data: [] } })));
        }
        const results = await Promise.all(calls);
        if (!active) return;

        setData(results[0].data.data);
        setEmployees((results[1].data.data || []).slice(0, 4));
        setDocuments((results[2].data.data || []).slice(0, 4));
        if (isPlatformAdmin && results[3]) {
          setPlatformTenants(results[3].data.data || []);
        }
      } catch (err) {
        if (active) setError(extractErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [isPlatformAdmin]);

  if (loading) return <LoadingScreen message={`Loading ${branding.companyName} workspace...`} />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  const { stats, usageSummary } = data;
  const usagePct = Math.min(100, Number(stats.monthlyUsagePercent || 0));
  const roleName = user?.role?.roleName || 'Viewer';
  const roleMeta = ROLE_META[roleName] || {
    badgeClass: 'role-hero-admin',
    icon: ShieldCheck,
    label: `${roleName.toUpperCase()} · CUSTOM ROLE`,
    tagline: 'Custom RBAC workspace tailored to your assigned permissions.',
  };
  const RoleIcon = roleMeta.icon;
  const dbName = `tenant_${subdomain.replace(/-/g, '_')}`;

  return (
    <div className="page-stack">
      {/* Dynamic Company + Role Hero Banner */}
      <section className="hero-banner">
        <div className="hero-banner-left">
          <div className="hero-top-pills">
            <span className={`role-hero-pill ${roleMeta.badgeClass}`}>
              <RoleIcon size={13} /> {roleMeta.label}
            </span>
            <span className="hero-isolation-pill">
              <Database size={13} /> Isolated DB: <code>{dbName}</code>
            </span>
          </div>

          <div className="hero-title-row">
            <BrandLogo logo={branding.logo} companyName={branding.companyName} size={52} />
            <div>
              <h1>Welcome back, {user?.name?.split(' ')[0]} 👋</h1>
              <p className="hero-subtitle">
                <strong>{branding.companyName}</strong> — {roleMeta.tagline}
              </p>
            </div>
          </div>
        </div>

        <div className="hero-banner-actions">
          {canManageBranding && (
            <Link to="/settings" className="btn hero-btn-light">
              <Palette size={15} /> Branding Studio
            </Link>
          )}
          <Link to="/employees" className="btn hero-btn-ghost">
            <Briefcase size={15} /> Team ({stats.totalEmployees})
          </Link>
          {canReadBilling && (
            <Link to="/billing" className="btn hero-btn-ghost">
              <CreditCard size={15} /> {stats.currentSubscription}
            </Link>
          )}
        </div>
      </section>

      {/* Read-only indicator for Viewer role */}
      {roleName === 'Viewer' && (
        <div className="alert alert-info">
          <div className="role-title-row">
            <Lock size={16} />
            <strong>Read-Only Workspace Mode</strong>
          </div>
          <span className="text-sm">
            Create, Edit, Delete, and Billing controls are enforced and blocked by backend RBAC
            middleware (<code>authorize.js</code>) for the Viewer role.
          </span>
        </div>
      )}

      {/* Super Admin Exclusive Platform Control Panel */}
      {isPlatformAdmin && platformTenants.length > 0 && (
        <article className="card platform-control-card">
          <div className="card-header">
            <div className="role-title-row">
              <Globe size={18} className="icon-primary" />
              <div>
                <h3>Platform Control Center (Super Admin Exclusive)</h3>
                <p className="muted-text text-sm">
                  Live registry loaded from <code>tenantos_master</code> — every company owns a
                  separate MongoDB database & theme.
                </p>
              </div>
            </div>
            <Link to="/settings" className="btn btn-secondary btn-sm">
              Manage Tenants <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="platform-tenant-grid">
            {platformTenants.map((t) => (
              <div
                key={t.id}
                className={`platform-tenant-tile ${
                  t.subdomain === subdomain ? 'platform-tenant-active' : ''
                }`}
              >
                <div className="platform-tile-top">
                  <span
                    className="color-dot"
                    style={{ backgroundColor: t.branding?.primaryColor || '#2563EB' }}
                  />
                  <strong>{t.companyName}</strong>
                  <StatusBadge status={t.status} />
                </div>
                <div className="platform-tile-meta">
                  <span>
                    DB: <code>{t.databaseName}</code>
                  </span>
                  <span>
                    Plan: <strong>{(t.subscription?.planId || 'starter').toUpperCase()}</strong>
                  </span>
                </div>
                <div className="platform-tile-actions">
                  {t.subdomain === subdomain ? (
                    <span className="badge badge-info">Current Workspace</span>
                  ) : (
                    <a
                      href={buildTenantUrl(t.subdomain, '/login')}
                      className="text-link text-sm inline-link"
                    >
                      Open {t.subdomain} <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </article>
      )}

      {/* KPI Metrics Grid */}
      <section className="stats-grid">
        <StatCard
          icon={Users}
          label="Workspace Users"
          value={formatNumber(stats.totalUsers)}
          helper={`${stats.activeUsers} active · ${stats.invitedUsers} invited`}
        />
        <StatCard
          icon={Briefcase}
          label="Employees"
          value={formatNumber(stats.totalEmployees)}
          helper={`Stored in ${dbName}`}
        />
        <StatCard
          icon={FileText}
          label="Internal Docs"
          value={formatNumber(stats.totalDocuments)}
          helper="Company vault records"
        />
        <StatCard
          icon={ShieldCheck}
          label="RBAC Roles"
          value={formatNumber(stats.assignedRoles)}
          helper="System + custom roles"
        />
        <StatCard
          icon={Activity}
          label="API Requests"
          value={formatNumber(stats.apiRequests)}
          helper={`of ${formatNumber(stats.monthlyApiLimit)} included`}
        />
        <StatCard
          icon={CreditCard}
          label="Subscription"
          value={stats.currentSubscription}
          helper={`Est. ${formatCurrency(stats.estimatedBillUsd)} / mo`}
          accent
        />
      </section>

      {/* Isolated Company Employees & Documents Snapshot */}
      <section className="grid-2-col">
        <article className="card">
          <div className="card-header">
            <div className="role-title-row">
              <Briefcase size={18} className="icon-primary" />
              <h3>{branding.companyName} Team</h3>
            </div>
            <Link to="/employees" className="text-link text-sm inline-link">
              View all <ArrowUpRight size={14} />
            </Link>
          </div>
          {employees.length === 0 ? (
            <p className="muted-text text-sm">No employees added yet.</p>
          ) : (
            <div className="snapshot-list">
              {employees.map((emp) => (
                <div key={emp.id} className="snapshot-item">
                  <div className="entity-avatar entity-avatar-sm">{getInitials(emp.fullName)}</div>
                  <div className="snapshot-info">
                    <strong>{emp.fullName}</strong>
                    <span className="muted-text text-sm">{emp.designation || emp.department}</span>
                  </div>
                  <span className="role-chip">{emp.department}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="card">
          <div className="card-header">
            <div className="role-title-row">
              <FileText size={18} className="icon-primary" />
              <h3>Recent Company Documents</h3>
            </div>
            <Link to="/documents" className="text-link text-sm inline-link">
              View vault <ArrowUpRight size={14} />
            </Link>
          </div>
          {documents.length === 0 ? (
            <p className="muted-text text-sm">No documents uploaded yet.</p>
          ) : (
            <div className="snapshot-list">
              {documents.map((doc) => (
                <div key={doc.id} className="snapshot-item">
                  <div className="doc-icon-box doc-icon-sm">
                    <FileText size={15} />
                  </div>
                  <div className="snapshot-info">
                    <strong>{doc.title}</strong>
                    <span className="muted-text text-sm truncate">
                      {doc.contentSummary || 'Internal record'}
                    </span>
                  </div>
                  <span className="badge badge-neutral">{doc.category}</span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Usage Chart & Quota */}
      <section className="grid-2-col">
        <article className="card">
          <div className="card-header">
            <div>
              <h3>Daily API Usage (Last 14 Days)</h3>
              <p className="muted-text text-sm">
                Billing period <strong>{usageSummary.billingPeriod}</strong>
              </p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={usageSummary.dailySeries}>
                <defs>
                  <linearGradient id="primaryArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={branding.primaryColor} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={branding.primaryColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="requests"
                  stroke={branding.primaryColor}
                  strokeWidth={2.5}
                  fill="url(#primaryArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card">
          <div className="card-header">
            <div>
              <h3>Plan Quota Utilization</h3>
              <p className="muted-text text-sm">
                {tenant?.subscription?.planId?.toUpperCase() || 'STARTER'} plan monthly allowance
              </p>
            </div>
            <Gauge size={18} className="icon-primary" />
          </div>
          <div className="quota-block">
            <div className="quota-row">
              <span>
                {formatNumber(usageSummary.usage.billableRequests)} /{' '}
                {formatNumber(usageSummary.usage.planLimit)}
              </span>
              <strong>{usageSummary.usage.usagePercentage}%</strong>
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill ${usagePct >= 90 ? 'progress-danger' : ''}`}
                style={{ width: `${usagePct}%` }}
              />
            </div>
          </div>
          <div className="mini-metrics">
            <div>
              <span className="muted-text text-sm">Remaining Included</span>
              <strong>{formatNumber(usageSummary.usage.remainingIncluded)}</strong>
            </div>
            <div>
              <span className="muted-text text-sm">Overage Units</span>
              <strong>{formatNumber(usageSummary.usage.billableOverageUnits)}</strong>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}

export default DashboardHome;
