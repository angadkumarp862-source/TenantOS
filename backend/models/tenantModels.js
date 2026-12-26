const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema(
  {
    permissionName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    subject: { type: String, required: true, trim: true },
    action: {
      type: String,
      required: true,
      enum: ['create', 'read', 'update', 'delete', 'manage'],
      lowercase: true,
    },
    resource: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'permissions' }
);

const roleSchema = new mongoose.Schema(
  {
    roleName: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 240, default: '' },
    permissions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Permission' }],
    tenantId: { type: String, required: true, index: true },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'roles' }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true, index: true },
    tenantId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['active', 'invited', 'deactivated'],
      default: 'active',
      index: true,
    },
    jobTitle: { type: String, trim: true, maxlength: 80, default: '' },
    avatarUrl: { type: String, trim: true, maxlength: 500, default: '' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' }
);

// Week 2 required isolated collections
const employeeSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    department: { type: String, trim: true, default: 'General' },
    designation: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    tenantId: { type: String, required: true, index: true },
  },
  { timestamps: true, collection: 'employees' }
);

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    category: { type: String, trim: true, default: 'general' },
    tenantId: { type: String, required: true, index: true },
  },
  { timestamps: true, collection: 'settings' }
);

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'general' },
    contentSummary: { type: String, trim: true, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    tenantId: { type: String, required: true, index: true },
  },
  { timestamps: true, collection: 'documents' }
);

const usageLogSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, trim: true },
    method: { type: String, required: true, uppercase: true },
    statusCode: { type: Number, required: true },
    usageDate: { type: String, required: true, index: true }, // YYYY-MM-DD
    billingPeriod: { type: String, required: true, index: true }, // YYYY-MM
    requestCount: { type: Number, default: 1, min: 1 },
    billable: { type: Boolean, default: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'usage_logs' }
);

usageLogSchema.index({ tenantId: 1, billingPeriod: 1, usageDate: 1 });
usageLogSchema.index({ tenantId: 1, billingPeriod: 1, endpoint: 1 });

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenantId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null },
    replacedByHash: { type: String, default: null },
    userAgent: { type: String, default: '' },
  },
  { timestamps: true, collection: 'refresh_tokens' }
);

const passwordResetTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenantId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'password_reset_tokens' }
);

/**
 * Safely register/retrieve models scoped to a single tenant Mongoose connection.
 * Prevents OverwriteModelError and guarantees strict per-tenant isolation.
 */
const registerTenantModels = (conn) => ({
  Permission: conn.models.Permission || conn.model('Permission', permissionSchema),
  Role: conn.models.Role || conn.model('Role', roleSchema),
  User: conn.models.User || conn.model('User', userSchema),
  Employee: conn.models.Employee || conn.model('Employee', employeeSchema),
  Setting: conn.models.Setting || conn.model('Setting', settingSchema),
  Document: conn.models.Document || conn.model('Document', documentSchema),
  UsageLog: conn.models.UsageLog || conn.model('UsageLog', usageLogSchema),
  RefreshToken: conn.models.RefreshToken || conn.model('RefreshToken', refreshTokenSchema),
  PasswordResetToken:
    conn.models.PasswordResetToken || conn.model('PasswordResetToken', passwordResetTokenSchema),
});

module.exports = { registerTenantModels };
