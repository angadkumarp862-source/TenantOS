import React, { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Check,
  ExternalLink,
  AlertTriangle,
  Receipt,
} from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, formatDate, formatNumber } from '../../utils/tenant';
import StatusBadge from '../../components/StatusBadge';
import LoadingScreen from '../../components/LoadingScreen';

function BillingPage() {
  const { hasPermission } = useAuth();
  const canUpdateBilling = hasPermission('billing:update');

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/billing/overview');
      setOverview(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckout = async (planId) => {
    setBusyPlan(planId);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/billing/checkout', { planId });
      if (res.data.data?.url) {
        window.location.href = res.data.data.url;
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyPlan('');
    }
  };

  const handlePortal = async () => {
    setError('');
    try {
      const res = await api.post('/billing/portal');
      if (res.data.data?.url) {
        window.location.href = res.data.data.url;
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCancel = async () => {
    if (!window.confirm('Schedule subscription cancellation at the end of the current period?')) {
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await api.post('/billing/cancel');
      setNotice(res.data.message);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingScreen message="Loading billing overview..." />;
  if (!overview) return <div className="alert alert-danger">{error || 'Unable to load billing.'}</div>;

  const { subscription, usageSummary, plans, invoices, stripeConfigured, webhookConfigured } =
    overview;
  const pct = Math.min(100, Number(usageSummary.usage.usagePercentage || 0));

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Billing & Subscriptions</h1>
          <p className="muted-text">
            Stripe Billing, metered API usage, invoices, and plan upgrades.
          </p>
        </div>
        {canUpdateBilling && (
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={handlePortal}>
              <ExternalLink size={16} /> Customer Portal
            </button>
            {subscription.stripeSubscriptionId && !subscription.cancelAtPeriodEnd && (
              <button type="button" className="btn btn-danger-outline" onClick={handleCancel}>
                Cancel Subscription
              </button>
            )}
          </div>
        )}
      </div>

      {!stripeConfigured && (
        <div className="alert alert-warning">
          <AlertTriangle size={16} />
          <span>
            <strong>Stripe Test Mode not configured yet.</strong> Add <code>STRIPE_SECRET_KEY</code>,{' '}
            <code>STRIPE_WEBHOOK_SECRET</code>, and Stripe Price IDs in <code>backend/.env</code> to
            enable live Checkout, Customer Portal, and metered billing sync. Usage tracking and
            estimates below are live.
          </span>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <section className="grid-2-col">
        <article className="card">
          <div className="card-header">
            <div className="role-title-row">
              <CreditCard size={18} className="icon-primary" />
              <h3>Current Subscription</h3>
            </div>
            <StatusBadge status={subscription.status} />
          </div>
          <div className="detail-stack">
            <div className="detail-row">
              <span>Active Plan</span>
              <strong>{subscription.planName}</strong>
            </div>
            <div className="detail-row">
              <span>Base Monthly Price</span>
              <strong>{formatCurrency(subscription.monthlyPriceUsd)}</strong>
            </div>
            <div className="detail-row">
              <span>Billing Cycle</span>
              <strong>{usageSummary.billingPeriod}</strong>
            </div>
            <div className="detail-row">
              <span>Period End</span>
              <strong>{formatDate(subscription.currentPeriodEnd)}</strong>
            </div>
            <div className="detail-row">
              <span>Webhook Verification</span>
              <StatusBadge
                status={webhookConfigured ? 'active' : 'inactive'}
                label={webhookConfigured ? 'Configured' : 'Not Set'}
              />
            </div>
            {subscription.cancelAtPeriodEnd && (
              <div className="alert alert-warning text-sm">
                Subscription is scheduled to cancel at the end of this billing period.
              </div>
            )}
          </div>
        </article>

        <article className="card">
          <div className="card-header">
            <h3>Monthly Usage & Estimated Bill</h3>
          </div>
          <div className="quota-block">
            <div className="quota-row">
              <span>
                {formatNumber(usageSummary.usage.billableRequests)} /{' '}
                {formatNumber(usageSummary.usage.planLimit)} API requests
              </span>
              <strong>{usageSummary.usage.usagePercentage}%</strong>
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill ${pct >= 90 ? 'progress-danger' : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
          <div className="detail-stack">
            <div className="detail-row">
              <span>Base Plan</span>
              <strong>{formatCurrency(usageSummary.billingEstimate.basePriceUsd)}</strong>
            </div>
            <div className="detail-row">
              <span>Metered Overage ({usageSummary.usage.billableOverageUnits} units)</span>
              <strong>{formatCurrency(usageSummary.billingEstimate.overageAmountUsd)}</strong>
            </div>
            <div className="detail-row detail-total">
              <span>Estimated Total</span>
              <strong>{formatCurrency(usageSummary.billingEstimate.totalEstimatedUsd)}</strong>
            </div>
          </div>
        </article>
      </section>

      <section>
        <h2 className="section-title">Subscription Plans</h2>
        <div className="plans-grid">
          {plans.map((plan) => {
            const isCurrent = plan.id === subscription.planId;
            return (
              <article
                key={plan.id}
                className={`plan-card ${isCurrent ? 'plan-card-current' : ''} ${
                  plan.recommended ? 'plan-card-recommended' : ''
                }`}
              >
                <div className="plan-card-top">
                  <h3>{plan.name}</h3>
                  {isCurrent ? (
                    <span className="badge badge-success">Current</span>
                  ) : plan.recommended ? (
                    <span className="badge badge-info">Recommended</span>
                  ) : null}
                </div>
                <p className="muted-text text-sm">{plan.tagline}</p>
                <div className="plan-price">
                  <strong>{formatCurrency(plan.monthlyPriceUsd)}</strong>
                  <span>/ month</span>
                </div>
                <div className="muted-text text-sm">
                  {formatNumber(plan.monthlyApiLimit)} API reqs included · then{' '}
                  {formatCurrency(plan.overagePriceUsdPerUnit)} /{' '}
                  {formatNumber(plan.overageUnitRequests)} reqs
                </div>
                <ul className="plan-features">
                  {plan.features.map((f) => (
                    <li key={f}>
                      <Check size={15} className="icon-primary" /> {f}
                    </li>
                  ))}
                </ul>
                {canUpdateBilling && (
                  <button
                    type="button"
                    className={`btn btn-block ${isCurrent ? 'btn-secondary' : 'btn-primary'}`}
                    disabled={isCurrent || busyPlan === plan.id}
                    onClick={() => handleCheckout(plan.id)}
                  >
                    {isCurrent
                      ? 'Current Plan'
                      : busyPlan === plan.id
                      ? 'Redirecting...'
                      : `Switch to ${plan.name}`}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <article className="card">
        <div className="card-header">
          <div className="role-title-row">
            <Receipt size={18} className="icon-primary" />
            <h3>Invoices & Payment History</h3>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Period</th>
                <th>Amount Due</th>
                <th>Amount Paid</th>
                <th>Status</th>
                <th className="text-right">Link</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center muted-text">
                    No Stripe invoices synced yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.stripeInvoiceId}>
                    <td>
                      <code>{inv.invoiceNumber || inv.stripeInvoiceId}</code>
                    </td>
                    <td className="text-sm muted-text">{formatDate(inv.periodStart)}</td>
                    <td>{formatCurrency(inv.amountDue, inv.currency)}</td>
                    <td>{formatCurrency(inv.amountPaid, inv.currency)}</td>
                    <td>
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="text-right">
                      {inv.hostedInvoiceUrl ? (
                        <a
                          href={inv.hostedInvoiceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-link"
                        >
                          View
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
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

export default BillingPage;
