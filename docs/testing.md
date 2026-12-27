# TenantOS Testing Guide

## Postman Collection Setup (Manual API Testing)

Import both files from `docs/` into Postman:
1. [TenantOS.postman_collection.json](TenantOS.postman_collection.json) — Covers every Week 1–4 endpoint across 6 folders (`System`, `Tenant & Branding`, `Authentication`, `RBAC & Permissions`, `User Management`, `Usage & Stripe Billing`).
2. [TenantOS.postman_environment.json](TenantOS.postman_environment.json) — Select the **TenantOS Local** environment in the top-right dropdown.

Quick test workflow:
- Set `tenantSubdomain` to `abc`, `xyz`, `inactive-co` (`403 TENANT_INACTIVE`), or `ghost` (`404 TENANT_NOT_FOUND`).
- Run **3. Authentication → Login** — test scripts automatically save `accessToken` and `refreshToken` to your environment.
- Switch `tenantSubdomain` to `xyz` and call **5. User Management → List Users** with ABC's token to confirm `403 CROSS_TENANT_FORBIDDEN`.
- Run **4. RBAC → Create Custom Role** and **5. Users → Create User** — `roleId` and `userId` auto-populate for subsequent requests.

## Automated Backend Unit & Security Tests (Fast, No DB Required)

```powershell
cd "d:\internship task\infotact internship\TenantOS\backend"
npm run test:unit
```

## Full Backend Integration Tests (Jest + Supertest + MongoDB)

Pass an Atlas or local MongoDB URI via `TEST_MONGO_URI`, or omit it to use `mongodb-memory-server`:

```powershell
cd "d:\internship task\infotact internship\TenantOS\backend"
$env:TEST_MONGO_URI="YOUR_MONGO_URI"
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
