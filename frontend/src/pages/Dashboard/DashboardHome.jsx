import React, { useEffect, useState } from 'react';
import {
  Users,
  UserCheck,
  ShieldCheck,
  Activity,
  CreditCard,
  Gauge,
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
import { formatCurrency, formatNumber } from '../../utils/tenant';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LoadingScreen from '../../components/LoadingScreen';

function DashboardHome() {
  const { branding, subdomain } = useTenantTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.get('/tenant/dashboard/stats');
        if (active) setData(res.data.data);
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
  }, []);

  if (loading) return <LoadingScreen message="Loading dashboard metrics..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  const { stats, usageSummary } = data;
  const usagePct = Math.min(100, Number(stats.monthlyUsagePercent || 0));

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>{branding.companyName} Dashboard</h1>
          <p className="muted-text">
            Isolated workspace overview for <code>{subdomain}</code> · Billing cycle{' '}
            <strong>{usageSummary.billingPeriod}</strong>
          </p>
        </div>
        <StatusBadge status={stats.subscriptionStatus} label={`${stats.currentSubscription} Plan`} />
      </div>

      <section className="stats-grid">
        <StatCard
          icon={Users}
          label="Total Users"
          value={formatNumber(stats.totalUsers)}
          helper={`${stats.invitedUsers} invited`}
        />
        <StatCard
          icon={UserCheck}
          label="Active Users"
          value={formatNumber(stats.activeUsers)}
          helper="Tenant-scoped accounts"
        />
        <StatCard
          icon={ShieldCheck}
          label="Assigned Roles"
          value={formatNumber(stats.assignedRoles)}
          helper="System + custom RBAC"
        />
        <StatCard
          icon={Activity}
          label="API Requests"
          value={formatNumber(stats.apiRequests)}
          helper={`of ${formatNumber(stats.monthlyApiLimit)} limit`}
        />
        <StatCard
          icon={CreditCard}
          label="Current Subscription"
          value={stats.currentSubscription}
          helper={`Est. ${formatCurrency(stats.estimatedBillUsd)} / mo`}
          accent
        />
        <StatCard
          icon={Gauge}
          label="Monthly Usage"
          value={`${stats.monthlyUsagePercent}%`}
          helper={`${formatNumber(usageSummary.usage.overageRequests)} overage reqs`}
        />
      </section>

      <section className="grid-2-col">
        <article className="card">
          <div className="card-header">
            <div>
              <h3>Daily API Usage (Last 14 Days)</h3>
              <p className="muted-text text-sm">Tracked requests inside this tenant database</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={usageSummary.dailySeries}>
                <defs>
                  <linearGradient id="primaryArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={branding.primaryColor} stopOpacity={0.28} />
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
                  strokeWidth={2}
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
                Distinguishing tracked traffic, plan limits, and billable overages
              </p>
            </div>
          </div>

          <div className="quota-block">
            <div className="quota-row">
              <span>Included Monthly Allowance</span>
              <strong>
                {formatNumber(usageSummary.usage.billableRequests)} /{' '}
                {formatNumber(usageSummary.usage.planLimit)}
              </strong>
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
              <span className="muted-text text-sm">Billable Overage Units</span>
              <strong>{formatNumber(usageSummary.usage.billableOverageUnits)}</strong>
            </div>
            <div>
              <span className="muted-text text-sm">Employees</span>
              <strong>{formatNumber(stats.totalEmployees)}</strong>
            </div>
            <div>
              <span className="muted-text text-sm">Documents</span>
              <strong>{formatNumber(stats.totalDocuments)}</strong>
            </div>
          </div>
        </article>
      </section>

      <article className="card">
        <div className="card-header">
          <h3>Top Endpoints This Period</h3>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Endpoint</th>
                <th className="text-right">Requests</th>
                <th className="text-right">Billable</th>
              </tr>
            </thead>
            <tbody>
              {usageSummary.topEndpoints.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center muted-text">
                    No API usage recorded yet.
                  </td>
                </tr>
              ) : (
                usageSummary.topEndpoints.map((ep) => (
                  <tr key={`${ep.method}-${ep.endpoint}`}>
                    <td>
                      <span className="method-pill">{ep.method}</span>
                    </td>
                    <td>
                      <code>{ep.endpoint}</code>
                    </td>
                    <td className="text-right">{formatNumber(ep.requests)}</td>
                    <td className="text-right">{formatNumber(ep.billable)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}

export default DashboardHome;
