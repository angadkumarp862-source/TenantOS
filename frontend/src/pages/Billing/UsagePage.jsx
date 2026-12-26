import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Activity, AlertCircle, Layers } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api, { extractErrorMessage } from '../../services/api';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, formatNumber } from '../../utils/tenant';
import StatCard from '../../components/StatCard';
import LoadingScreen from '../../components/LoadingScreen';

function UsagePage() {
  const { branding } = useTenantTheme();
  const { hasPermission } = useAuth();
  const canSync = hasPermission('usage:manage');

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/usage/summary');
      setSummary(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSyncUsage = async () => {
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/billing/sync-usage');
      setNotice(res.data.message);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  if (loading) return <LoadingScreen message="Loading API usage analytics..." />;
  if (!summary) return <div className="alert alert-danger">{error || 'Unable to load usage.'}</div>;

  const pct = Math.min(100, Number(summary.usage.usagePercentage || 0));

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>API Usage Analytics</h1>
          <p className="muted-text">
            Metered traffic tracking for billing period <strong>{summary.billingPeriod}</strong>
          </p>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={load}>
            <RefreshCw size={16} /> Refresh
          </button>
          {canSync && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSyncUsage}
              disabled={syncing}
            >
              <Layers size={16} /> {syncing ? 'Syncing...' : 'Sync Metered Usage'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <section className="stats-grid">
        <StatCard
          icon={Activity}
          label="Tracked Requests"
          value={formatNumber(summary.usage.trackedRequests)}
          helper="All non-health API calls"
        />
        <StatCard
          icon={Layers}
          label="Plan Included Limit"
          value={formatNumber(summary.usage.planLimit)}
          helper={`${summary.plan.name} plan quota`}
        />
        <StatCard
          icon={AlertCircle}
          label="Overage Requests"
          value={formatNumber(summary.usage.overageRequests)}
          helper={`${formatNumber(summary.usage.billableOverageUnits)} billable unit(s)`}
        />
        <StatCard
          icon={Activity}
          label="Estimated Bill"
          value={formatCurrency(summary.billingEstimate.totalEstimatedUsd)}
          helper={`Base ${formatCurrency(summary.billingEstimate.basePriceUsd)} + ${formatCurrency(
            summary.billingEstimate.overageAmountUsd
          )} overage`}
          accent
        />
      </section>

      <article className="card">
        <div className="quota-row">
          <span>Monthly Usage vs Included Plan Limit</span>
          <strong>{summary.usage.usagePercentage}%</strong>
        </div>
        <div className="progress-track">
          <div
            className={`progress-fill ${pct >= 90 ? 'progress-danger' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </article>

      <article className="card">
        <div className="card-header">
          <h3>Daily Request Volume</h3>
        </div>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={summary.dailySeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="requests" fill={branding.primaryColor} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      <article className="card">
        <div className="card-header">
          <h3>Endpoint Breakdown</h3>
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
              {summary.topEndpoints.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center muted-text">
                    No endpoint usage recorded yet.
                  </td>
                </tr>
              ) : (
                summary.topEndpoints.map((ep) => (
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

export default UsagePage;
