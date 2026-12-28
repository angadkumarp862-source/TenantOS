const { z } = require('zod');
const { HEX_COLOR_REGEX, isSafeUrl } = require('./sanitize');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: passwordSchema,
  jobTitle: z.string().trim().max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset token is required'),
  password: passwordSchema,
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isSafeUrl, 'Avatar URL must use http(s) or relative path')
    .optional(),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: passwordSchema.optional(),
  roleId: z.string().min(1, 'Role is required'),
  jobTitle: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'invited', 'deactivated']).optional(),
});

const inviteUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  roleId: z.string().min(1, 'Role is required'),
  jobTitle: z.string().trim().max(80).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roleId: z.string().min(1).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'invited', 'deactivated']).optional(),
});

const createRoleSchema = z.object({
  roleName: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).optional(),
  permissions: z.array(z.string().min(1)).default([]),
});

const updateRoleSchema = z.object({
  roleName: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  permissions: z.array(z.string().min(1)).optional(),
});

const updateBrandingSchema = z.object({
  companyName: z.string().trim().min(2).max(100).optional(),
  logo: z
    .string()
    .trim()
    .max(500)
    .refine(isSafeUrl, 'Logo URL must use http(s) or relative path')
    .optional(),
  primaryColor: z.string().regex(HEX_COLOR_REGEX, 'Primary color must be a valid hex code').optional(),
  secondaryColor: z
    .string()
    .regex(HEX_COLOR_REGEX, 'Secondary color must be a valid hex code')
    .optional(),
  backgroundColor: z
    .string()
    .regex(HEX_COLOR_REGEX, 'Background color must be a valid hex code')
    .optional(),
  textColor: z.string().regex(HEX_COLOR_REGEX, 'Text color must be a valid hex code').optional(),
});

const updateSettingsSchema = z.object({
  companyName: z.string().trim().min(2).max(100).optional(),
  allowSelfRegistration: z.boolean().optional(),
  defaultRoleName: z.string().trim().min(2).max(60).optional(),
  usageTrackingEnabled: z.boolean().optional(),
  notifyOnLimitPercent: z.number().int().min(10).max(100).optional(),
  supportEmail: z.string().trim().email().or(z.literal('')).optional(),
});

const checkoutSchema = z.object({
  planId: z.enum(['starter', 'professional', 'enterprise']),
});

const updateTenantStatusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
});

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const updateEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const createDocumentSchema = z.object({
  title: z.string().trim().min(2, 'Document title is required').max(140),
  category: z.string().trim().max(60).optional(),
  contentSummary: z.string().trim().max(1000).optional(),
});

const updateDocumentSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().max(60).optional(),
  contentSummary: z.string().trim().max(1000).optional(),
});

const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: details[0]?.message || 'Invalid request payload',
        details,
      },
    });
  }
  req.body = result.data;
  return next();
};

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  profileUpdateSchema,
  createUserSchema,
  inviteUserSchema,
  updateUserSchema,
  createRoleSchema,
  updateRoleSchema,
  updateBrandingSchema,
  updateSettingsSchema,
  checkoutSchema,
  updateTenantStatusSchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  createDocumentSchema,
  updateDocumentSchema,
  validateBody,
};
