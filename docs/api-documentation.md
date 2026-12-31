# TenantOS REST API Documentation

All tenant-scoped endpoints require either a valid wildcard subdomain `Host` header (e.g. `abc.127.0.0.1.nip.io:5000`) or, in local non-production Postman testing on `localhost`, the `X-Tenant-Subdomain: abc` header.

## System

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Root API health check |

## Tenant & Settings

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/tenant/me` | Public (tenant host) | Public tenant metadata & active config |
| `GET` | `/api/tenant/branding` | Public (tenant host) | Branding colors, logo, company name |
| `GET` | `/api/tenant/health` | Public (tenant host) | Verifies tenant MongoDB connectivity & pool |
| `GET` | `/api/tenant/dashboard/stats` | `reports:read` | Dashboard KPIs + 14-day usage series |
| `GET` | `/api/tenant/settings` | `settings:read` | Read company & branding settings |
| `PATCH` | `/api/tenant/branding` | `settings:update` | Update white-label branding |
| `PATCH` | `/api/tenant/settings` | `settings:update` | Update workspace configuration |
| `GET` | `/api/tenant/platform/tenants` | `platform:read` | Super Admin: list all tenants |
| `PATCH` | `/api/tenant/platform/tenants/:id/status` | `platform:manage` | Super Admin: activate/deactivate tenant |

## Authentication

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (tenant host) | Self-register inside tenant workspace |
| `POST` | `/api/auth/login` | Public (tenant host) | Sign in, returns JWT access + refresh token |
| `POST` | `/api/auth/refresh` | Refresh token | Rotate refresh token & issue new access token |
| `POST` | `/api/auth/logout` | Refresh token | Revoke refresh token & clear cookie |
| `POST` | `/api/auth/forgot-password` | Public (tenant host) | Generate password reset token |
| `POST` | `/api/auth/reset-password` | Reset token | Reset password & revoke sessions |
| `GET` | `/api/auth/me` | Authenticated | Current user profile & permissions |
| `PATCH` | `/api/auth/me` | Authenticated | Update own profile |
| `POST` | `/api/auth/change-password` | Authenticated | Change password & revoke old sessions |

## RBAC & Permissions

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/rbac/permissions` | `roles:read` | Dynamic permission catalog |
| `GET` | `/api/rbac/roles` | `roles:read` | List/search tenant roles with user counts |
| `POST` | `/api/rbac/roles` | `roles:create` | Create custom role |
| `PATCH` | `/api/rbac/roles/:id` | `roles:update` | Update role & assigned permissions |
| `DELETE` | `/api/rbac/roles/:id` | `roles:delete` | Delete unused custom role |

## User Management

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users` | `users:read` | List/search/filter/paginate tenant users |
| `GET` | `/api/users/:id` | `users:read` | Get user details |
| `POST` | `/api/users` | `users:create` | Add user directly |
| `POST` | `/api/users/invite` | `users:create` | Invite user with reset/onboarding token |
| `PATCH` | `/api/users/:id` | `users:update` | Edit user profile, role, or status |
| `DELETE` | `/api/users/:id` | `users:delete` | Delete user (protects self & last admin) |

## Isolated Tenant Resources (Week 2 Collections)

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/employees` | `users:read` | List/search/filter tenant employees |
| `GET` | `/api/employees/stats` | `users:read` | Tenant employee counts & department breakdown |
| `GET` | `/api/employees/export` | `users:read` | Formula-injection-safe CSV export of employees |
| `POST` | `/api/employees` | `users:create` | Add employee to tenant database |
| `PATCH` | `/api/employees/:id` | `users:update` | Update employee record |
| `DELETE` | `/api/employees/:id` | `users:delete` | Remove employee record |
| `GET` | `/api/documents` | `reports:read` | List/search/filter tenant documents |
| `GET` | `/api/documents/stats` | `reports:read` | Tenant document counts & category breakdown |
| `GET` | `/api/documents/export` | `reports:read` | Formula-injection-safe CSV export of documents |
| `POST` | `/api/documents` | `settings:update` | Create tenant document metadata |
| `PATCH` | `/api/documents/:id` | `settings:update` | Update document record |
| `DELETE` | `/api/documents/:id` | `settings:update` | Delete document record |

## Usage & Stripe Billing

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/usage/summary` | `usage:read` | Billing period usage, chart series & estimate |
| `GET` | `/api/billing/plans` | Public | Configurable Starter/Pro/Enterprise plans |
| `GET` | `/api/billing/overview` | `billing:read` | Subscription, usage, invoices & sync history |
| `POST` | `/api/billing/checkout` | `billing:update` | Create Stripe Checkout subscription session |
| `POST` | `/api/billing/portal` | `billing:update` | Create Stripe Customer Portal session |
| `POST` | `/api/billing/cancel` | `billing:update` | Schedule cancel at period end |
| `POST` | `/api/billing/sync-usage` | `usage:manage` | Idempotent Stripe metered usage sync |
| `POST` | `/api/billing/webhook` | Stripe-Signature | Raw-body verified idempotent webhook handler |
