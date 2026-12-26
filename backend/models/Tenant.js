const mongoose = require('mongoose');
const { SUBDOMAIN_REGEX, DB_NAME_REGEX, HEX_COLOR_REGEX } = require('../utils/sanitize');

const brandingSchema = new mongoose.Schema(
  {
    companyName: { type: String, trim: true, maxlength: 100 },
    logo: { type: String, trim: true, maxlength: 500, default: '' },
    primaryColor: {
      type: String,
      default: '#2563EB',
      validate: {
        validator: (v) => HEX_COLOR_REGEX.test(v),
        message: 'Primary color must be a valid hex color',
      },
    },
    secondaryColor: {
      type: String,
      default: '#1E40AF',
      validate: {
        validator: (v) => HEX_COLOR_REGEX.test(v),
        message: 'Secondary color must be a valid hex color',
      },
    },
    backgroundColor: {
      type: String,
      default: '#F8FAFC',
      validate: {
        validator: (v) => HEX_COLOR_REGEX.test(v),
        message: 'Background color must be a valid hex color',
      },
    },
    textColor: {
      type: String,
      default: '#0F172A',
      validate: {
        validator: (v) => HEX_COLOR_REGEX.test(v),
        message: 'Text color must be a valid hex color',
      },
    },
  },
  { _id: false }
);

const tenantSettingsSchema = new mongoose.Schema(
  {
    allowSelfRegistration: { type: Boolean, default: true },
    defaultRoleName: { type: String, default: 'Viewer', trim: true },
    usageTrackingEnabled: { type: Boolean, default: true },
    notifyOnLimitPercent: { type: Number, default: 80, min: 10, max: 100 },
    supportEmail: { type: String, trim: true, lowercase: true, default: '' },
  },
  { _id: false }
);

const subscriptionSchema = new mongoose.Schema(
  {
    planId: {
      type: String,
      enum: ['starter', 'professional', 'enterprise'],
      default: 'starter',
    },
    status: {
      type: String,
      enum: ['active', 'trialing', 'past_due', 'canceled', 'incomplete', 'unpaid'],
      default: 'active',
    },
    stripeCustomerId: { type: String, default: null, index: true },
    stripeSubscriptionId: { type: String, default: null, index: true },
    stripeSubscriptionItemId: { type: String, default: null },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    lastPaymentStatus: { type: String, default: 'none' },
    lastInvoiceId: { type: String, default: null },
  },
  { _id: false }
);

const tenantSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    subdomain: {
      type: String,
      required: [true, 'Subdomain is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => SUBDOMAIN_REGEX.test(v),
        message: 'Subdomain must be lowercase alphanumeric with optional hyphens',
      },
      index: true,
    },
    databaseName: {
      type: String,
      required: [true, 'Database name is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => DB_NAME_REGEX.test(v),
        message: 'Database name must follow format tenant_<identifier>',
      },
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
      index: true,
    },
    branding: {
      type: brandingSchema,
      default: () => ({}),
    },
    settings: {
      type: tenantSettingsSchema,
      default: () => ({}),
    },
    subscription: {
      type: subscriptionSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
    collection: 'tenants',
  }
);

tenantSchema.pre('validate', function syncCompanyBrandingName(next) {
  if (this.companyName && (!this.branding || !this.branding.companyName)) {
    this.branding = { ...(this.branding || {}), companyName: this.companyName };
  }
  next();
});

const getTenantModel = (conn) => conn.models.Tenant || conn.model('Tenant', tenantSchema);

module.exports = {
  tenantSchema,
  getTenantModel,
};
