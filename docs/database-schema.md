# TenantOS Database Schema

## Master Database (`tenantos_master`)

### `tenants`
- `companyName` (String, required)
- `subdomain` (String, unique, lowercase validated slug)
- `databaseName` (String, unique, format `tenant_<identifier>`)
- `status` (`active` | `inactive` | `suspended`)
- `branding`: `{ companyName, logo, primaryColor, secondaryColor, backgroundColor, textColor }`
- `settings`: `{ allowSelfRegistration, defaultRoleName, usageTrackingEnabled, notifyOnLimitPercent, supportEmail }`
- `subscription`: `{ planId, status, stripeCustomerId, stripeSubscriptionId, stripeSubscriptionItemId, currentPeriodStart, currentPeriodEnd, cancelAtPeriodEnd, lastPaymentStatus, lastInvoiceId }`

### `stripe_events`
- `eventId` (String, unique — enforces webhook idempotency)
- `type`, `status`, `tenantId`, `processedAt`, `error`

### `invoices`
- `tenantId`, `stripeInvoiceId` (unique), `stripeCustomerId`, `invoiceNumber`, `amountDue`, `amountPaid`, `currency`, `status`, `hostedInvoiceUrl`, `invoicePdf`, `periodStart`, `periodEnd`, `paidAt`

### `usage_sync_records`
- `tenantId`, `idempotencyKey` (unique), `billingPeriod` (`YYYY-MM`), `trackedRequests`, `billableOverageUnits`, `stripeUsageRecordId`, `status`, `notes`, `syncedAt`

## Tenant Databases (`tenant_abc`, `tenant_xyz`, ...)

Each verified tenant receives its own isolated MongoDB database containing:
- `users` — Tenant users with bcrypt `passwordHash` (`select: false`), `role` ref, `tenantId`, `status`, `lastLoginAt`
- `roles` — Dynamic roles (`Super Admin`, `Tenant Admin`, `Manager`, `Viewer`, custom roles) with `permissions` refs and `tenantId`
- `permissions` — Granular permissions (`permissionName`, `subject`, `action`, `resource`, `description`)
- `employees` — Isolated tenant employee directory
- `settings` — Isolated tenant key/value settings
- `documents` — Isolated tenant documents metadata
- `usage_logs` — Indexed API usage log entries (`tenantId`, `endpoint`, `method`, `statusCode`, `usageDate`, `billingPeriod`, `requestCount`, `billable`)
- `refresh_tokens` — SHA-256 hashed refresh tokens with rotation & reuse detection
- `password_reset_tokens` — SHA-256 hashed expiring reset/invite tokens
