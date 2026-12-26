import React from 'react';
import { AlertTriangle, RefreshCw, ExternalLink } from 'lucide-react';
import { useTenantTheme } from '../context/TenantThemeContext';
import { buildTenantUrl } from '../utils/tenant';

function TenantError() {
  const { error, subdomain, hostname, refreshTenant } = useTenantTheme();

  const isInactive = error?.code === 'TENANT_INACTIVE';
  const isNetworkFailure = error?.code === 'TENANT_LOAD_FAILED';
  const title = isInactive
    ? 'Workspace Inactive'
    : isNetworkFailure
    ? 'Backend Server Unreachable'
    : error?.code === 'TENANT_SUBDOMAIN_REQUIRED'
    ? 'Select a Tenant Workspace'
    : 'Tenant Not Found';

  const message = isNetworkFailure
    ? 'Subdomain detected successfully, but the backend API (http://localhost:5000) could not be reached. Make sure backend/.env has a valid MONGO_URI, run npm run seed, and start the backend server.'
    : error?.message;

  return (
    <main className="center-page">
      <section className="error-card">
        <div className="error-icon-wrap">
          <AlertTriangle size={32} />
        </div>
        <span className="tenantos-kicker">TenantOS Multi-Tenant Router</span>
        <h1>{title}</h1>
        <p className="muted-text">{message}</p>

        <div className="error-meta">
          <div>
            <strong>Host:</strong> <code>{hostname}</code>
          </div>
          {subdomain && (
            <div>
              <strong>Subdomain:</strong> <code>{subdomain}</code>
            </div>
          )}
          {error?.code && (
            <div>
              <strong>Code:</strong> <code>{error.code}</code>
            </div>
          )}
        </div>

        <div className="error-actions">
          <button type="button" className="btn btn-primary" onClick={refreshTenant}>
            <RefreshCw size={16} />
            Retry Detection
          </button>
          <a className="btn btn-secondary" href={buildTenantUrl('abc', '/login')}>
            <ExternalLink size={16} />
            Open ABC Tenant
          </a>
          <a className="btn btn-secondary" href={buildTenantUrl('xyz', '/login')}>
            <ExternalLink size={16} />
            Open XYZ Tenant
          </a>
        </div>
      </section>
    </main>
  );
}

export default TenantError;
