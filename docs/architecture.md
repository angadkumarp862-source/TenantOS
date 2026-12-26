# TenantOS Architecture

TenantOS is a database-per-tenant Multi-Tenant B2B SaaS platform.

## High-Level Flow

```text
Browser (abc.127.0.0.1.nip.io:5173)
        |
        v
React + Vite Frontend (TenantThemeContext + AuthContext)
        |  HTTPS/REST + Bearer JWT
        v
Express.js API Server
  ├── Helmet, CORS (wildcard subdomains), Rate Limiting, NoSQL Sanitizer
  ├── Raw-body Stripe Webhook (/api/billing/webhook)
  ├── tenantResolver.js  ──► tenantos_master (tenants collection)
  ├── tenantDatabase.js  ──► Pooled connection cache (tenantDB.js)
  ├── authenticate.js    ──► JWT verification + strict tenant binding
  ├── authorize.js       ──► Dynamic Subject -> Action -> Resource RBAC
  └── usageTracker.js    ──► Non-blocking API usage logger (skips health/webhooks)
        |
        +──► tenant_abc (users, roles, permissions, employees, settings, documents, usage_logs)
        +──► tenant_xyz (users, roles, permissions, employees, settings, documents, usage_logs)
```

## Security Boundaries

1. **Server-Authoritative Tenant Resolution**: Tenant DB names are never accepted from client payloads. `tenantResolver.js` extracts the subdomain from the request hostname, queries `tenantos_master`, verifies `status === 'active'`, and passes the verified `req.tenant.databaseName` to `tenantDB.js`.
2. **Cross-Tenant Token Binding**: Every JWT embeds `tenantId` and `subdomain`. Presenting Tenant A's token against Tenant B returns HTTP `403 CROSS_TENANT_FORBIDDEN`.
3. **Pooled Connection Deduplication**: `tenantDB.js` uses a `Map` cache plus in-flight promise deduplication around `mongoose.createConnection()`, preventing duplicate connection pools under concurrent load.
4. **Dynamic RBAC & Escalation Guards**: Non-Super Admins cannot grant `platform:*` permissions, assign permissions they do not possess, or modify/delete the `Super Admin` role.
5. **Stripe Webhook Security**: Webhooks verify `Stripe-Signature` against the raw request buffer using `stripe.webhooks.constructEvent()` and store processed event IDs in `stripe_events` for idempotency.
