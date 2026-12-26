# TenantOS Testing Guide

## Automated Backend Tests (Jest + Supertest + MongoDB Memory Server)

```powershell
cd "d:\internship task\infotact internship\TenantOS\backend"
npm test
```

The suite spins up a real ephemeral MongoDB instance via `mongodb-memory-server` and verifies:
- Tenant resolution (`abc`, `xyz`, unknown 404, inactive 403, reserved 400)
- Separate database isolation (`tenant_abc` vs `tenant_xyz`) & connection pool reuse
- Authentication (login, invalid password, expired JWT, refresh rotation, reuse detection, forgot/reset password, cross-tenant JWT rejection)
- RBAC (Viewer read-only 403, Manager restriction, custom role enforcement, privilege escalation blocked)
- Usage tracking & billing estimates
- Stripe unconfigured safety (`503 STRIPE_NOT_CONFIGURED`)
- Stripe webhook signature verification (rejects bad signatures with `400`, processes valid signed events idempotently, isolates invoices across tenants)
- Duplicate metered usage sync prevention

## Live Stripe Test Mode Setup

1. Create a Stripe account and switch to **Test Mode**.
2. Copy your test keys into `TenantOS/backend/.env`:
   - `STRIPE_SECRET_KEY=sk_test_...`
   - `STRIPE_WEBHOOK_SECRET=whsec_...`
3. Create Products & recurring Prices (base + metered) for Starter, Professional, and Enterprise in Stripe Dashboard and fill `STRIPE_PRICE_*` env vars.
4. Forward webhooks locally using Stripe CLI:
   ```bash
   stripe listen --forward-to http://localhost:5000/api/billing/webhook
   ```

## Frontend Verification

```powershell
cd "d:\internship task\infotact internship\TenantOS\frontend"
npm run build
```
