import React from 'react';

const VARIANT_MAP = {
  active: 'success',
  paid: 'success',
  synced: 'success',
  succeeded: 'success',
  invited: 'info',
  trialing: 'info',
  skipped: 'neutral',
  inactive: 'warning',
  past_due: 'warning',
  incomplete: 'warning',
  deactivated: 'danger',
  canceled: 'danger',
  suspended: 'danger',
  payment_failed: 'danger',
  failed: 'danger',
  unpaid: 'danger',
};

function StatusBadge({ status, label }) {
  const key = String(status || '').toLowerCase();
  const variant = VARIANT_MAP[key] || 'neutral';
  const text = label || String(status || 'unknown').replace(/_/g, ' ');
  return <span className={`badge badge-${variant}`}>{text}</span>;
}

export default StatusBadge;
