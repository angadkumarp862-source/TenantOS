const mongoose = require('mongoose');
const { getTenantModel } = require('./Tenant');

// Idempotent Stripe webhook event store (master DB)
const stripeEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    type: { type: String, required: true },
    status: { type: String, enum: ['processed', 'failed'], default: 'processed' },
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null },
    processedAt: { type: Date, default: Date.now },
    error: { type: String, default: null },
  },
  { timestamps: true, collection: 'stripe_events' }
);

// Synced Stripe invoices & payment history (master DB)
const invoiceRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    stripeInvoiceId: { type: String, required: true, unique: true, index: true },
    stripeCustomerId: { type: String, default: null },
    invoiceNumber: { type: String, default: null },
    amountDue: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 },
    currency: { type: String, default: 'usd' },
    status: { type: String, default: 'open' },
    hostedInvoiceUrl: { type: String, default: null },
    invoicePdf: { type: String, default: null },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'invoices' }
);

// Idempotent metered usage sync ledger (master DB)
const usageSyncRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    billingPeriod: { type: String, required: true, index: true },
    trackedRequests: { type: Number, required: true },
    billableOverageUnits: { type: Number, required: true },
    stripeUsageRecordId: { type: String, default: null },
    status: { type: String, enum: ['synced', 'skipped', 'failed'], default: 'synced' },
    notes: { type: String, default: null },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'usage_sync_records' }
);

const getMasterModels = (conn) => ({
  Tenant: getTenantModel(conn),
  StripeEvent: conn.models.StripeEvent || conn.model('StripeEvent', stripeEventSchema),
  InvoiceRecord: conn.models.InvoiceRecord || conn.model('InvoiceRecord', invoiceRecordSchema),
  UsageSyncRecord:
    conn.models.UsageSyncRecord || conn.model('UsageSyncRecord', usageSyncRecordSchema),
});

module.exports = { getMasterModels };
