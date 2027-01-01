# TenantOS — Multi-Tenant B2B SaaS Architecture

TenantOS is a complete, modular, secure Multi-Tenant B2B SaaS platform built with **React.js (Vite)**, **Node.js / Express.js**, **MongoDB (database-per-tenant)**, **Dynamic RBAC**, and **Stripe Metered Billing**.

## Key Features

- **Week 1 — Tenant Resolution & Wildcard UI:** Dynamic subdomain resolution (`abc.127.0.0.1.nip.io:5173`, `xyz.127.0.0.1.nip.io:5173`), active/inactive tenant checks, and branded invalid-tenant screens.
- **Week 2 — Data Segregation & Dynamic Theming:** Dedicated MongoDB database per tenant (`tenant_abc`, `tenant_xyz`), pooled `mongoose.createConnection()` cache with concurrency deduplication, `TenantThemeContext`, and CSS-variable white-label theming.
- **Week 3 — Authentication & Dynamic RBAC:** `bcryptjs` password hashing, JWT access tokens, rotating SHA-256 hashed refresh tokens with reuse detection, forgot/reset password, tenant-bound JWT enforcement, granular `Subject → Action → Resource` permissions, privilege-escalation guards, checkbox-based permission matrix UI, and tenant user management.
- **Week 4 — Metered Billing & Stripe:** Configurable Starter/Professional/Enterprise plans, Stripe Checkout & Customer Portal integration, raw-body `Stripe-Signature` webhook verification, idempotent webhook & usage-sync ledgers, non-blocking API usage tracking middleware, Recharts analytics, and enterprise billing dashboard.

## Project Structure

```text
TenantOS/
├── backend/
│   ├── config/          # env, masterDB, tenantDB, plans, permissions, stripe
│   ├── controllers/     # tenant, auth, rbac, user, usage, billing
│   ├── middleware/      # tenantResolver, tenantDatabase, authenticate, authorize, usageTracker, errorHandler
│   ├── models/          # Tenant, masterModels, tenantModels
│   ├── routes/          # modular REST API routers
│   ├── services/        # authService, rbacService, userService, usageService, billingService
│   ├── utils/           # AppError, sanitize, subdomain, tokens, validation, seed
│   ├── tests/           # Jest + Supertest + mongodb-memory-server integration suite
│   ├── .env.example
│   ├── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/  # BrandLogo, Modal, PermissionMatrix, ProtectedRoute, StatCard, StatusBadge
│   │   ├── context/     # TenantThemeContext, AuthContext
│   │   ├── layouts/     # DashboardLayout
│   │   ├── pages/       # Auth, Dashboard, Users, Roles, Billing, Settings, TenantError, NotFound
│   │   ├── services/    # api.js (Axios + silent token refresh)
│   │   └── utils/       # tenant.js
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── docs/
│   ├── architecture.md
│   ├── api-documentation.md
│   ├── database-schema.md
│   └── testing.md
├── start.bat
├── .gitignore
└── README.md
```

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in both `backend/` and `frontend/` (never commit `.env` files):

```powershell
Copy-Item TenantOS\backend\.env.example TenantOS\backend\.env
Copy-Item TenantOS\frontend\.env.example TenantOS\frontend\.env
```

Set a valid `MONGO_URI` (MongoDB Atlas or local MongoDB), strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, and (for live payments) Stripe Test Mode keys in `backend/.env`.

### 2. Install & Seed Demo Tenants

```powershell
cd TenantOS\backend
npm install
npm run seed
```

Demo seeded credentials (development only):
- **ABC Corporation (`http://abc.127.0.0.1.nip.io:5173`)**
  - Super Admin: `superadmin@abc.tenantos.local` / `ChangeMe!Super123`
  - Tenant Admin: `admin@abc.tenantos.local` / `ChangeMe!Admin123`
  - Manager: `manager@abc.tenantos.local` / `ChangeMe!Manager123`
  - Viewer: `viewer@abc.tenantos.local` / `ChangeMe!Viewer123`
- **XYZ Technologies (`http://xyz.127.0.0.1.nip.io:5173`)**
  - Tenant Admin: `admin@xyz.tenantos.local` / `ChangeMe!Admin123`
- **Inactive Co (`http://inactive-co.127.0.0.1.nip.io:5173`)** — Rejected with `403 TENANT_INACTIVE`.

### 3. Run Locally

Double-click [start.bat](start.bat) on Windows, or run separately:

```powershell
# Terminal 1
cd TenantOS\backend
npm run dev

# Terminal 2
cd TenantOS\frontend
npm run dev
```

### 4. Run Automated Tests & Build

```powershell
cd TenantOS\backend
npm test

cd ..\frontend
npm run build
```

## Documentation

- [Architecture](docs/architecture.md)
- [API Documentation](docs/api-documentation.md)
- [Database Schema](docs/database-schema.md)
- [Testing & Stripe Setup](docs/testing.md)

## Milestones

- [x] Week 1: Tenant Resolution & Wildcard UI
- [x] Week 2: MongoDB Data Segregation & Dynamic Theming
- [x] Week 3: Authentication, Dynamic RBAC & User Management
- [x] Week 4: API Usage Tracking, Metered Billing & Stripe Integration
- [x] Enterprise SaaS Dashboard, Automated Tests & Documentation
- [x] Day 5: Employee Department Stats API, Formula-Safe CSV Export & Isolation Tests
- [x] Day 6: Document Category Stats API, Formula-Safe CSV Export & Export UI
- [x] Day 7: Live KPI Stat Banners & Category Quick Filters on Employees and Documents Pages
