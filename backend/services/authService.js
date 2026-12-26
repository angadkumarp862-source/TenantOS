const bcrypt = require('bcryptjs');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  generateRandomToken,
  parseDurationToMs,
} = require('../utils/tokens');
const { ensureTenantRbacSeeded } = require('./rbacService');

const sanitizeUserResponse = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  tenantId: String(user.tenantId),
  status: user.status,
  jobTitle: user.jobTitle || '',
  avatarUrl: user.avatarUrl || '',
  lastLoginAt: user.lastLoginAt || null,
  role: user.role
    ? {
        id: String(user.role._id),
        roleName: user.role.roleName,
        description: user.role.description,
        isSystem: user.role.isSystem,
      }
    : null,
  permissions: (user.role?.permissions || [])
    .map((p) => (typeof p === 'string' ? p : p.permissionName))
    .filter(Boolean),
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const issueSessionTokens = async ({ models, tenant, user, userAgent = '', rememberMe = false }) => {
  const { RefreshToken } = models;
  const jti = generateRandomToken(16);

  const accessToken = signAccessToken({
    userId: user._id,
    tenantId: tenant._id,
    subdomain: tenant.subdomain,
    roleId: user.role?._id || user.role,
    roleName: user.role?.roleName || 'Viewer',
    email: user.email,
  });

  const refreshToken = signRefreshToken({
    userId: user._id,
    tenantId: tenant._id,
    subdomain: tenant.subdomain,
    jti,
  });

  const baseMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);
  const ttlMs = rememberMe ? Math.max(baseMs, 30 * 24 * 60 * 60 * 1000) : baseMs;

  await RefreshToken.create({
    userId: user._id,
    tenantId: String(tenant._id),
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + ttlMs),
    userAgent: String(userAgent || '').slice(0, 240),
  });

  return { accessToken, refreshToken, expiresAt: new Date(Date.now() + ttlMs) };
};

const registerUser = async ({ models, tenant, payload, userAgent = '' }) => {
  if (tenant.settings?.allowSelfRegistration === false) {
    throw new AppError(
      'Self-registration is disabled for this workspace. Ask your admin for an invite.',
      403,
      'REGISTRATION_DISABLED'
    );
  }

  await ensureTenantRbacSeeded(models, String(tenant._id));

  const { User, Role } = models;
  const existing = await User.findOne({ email: payload.email.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists in this workspace.', 409, 'EMAIL_EXISTS');
  }

  const defaultRoleName = tenant.settings?.defaultRoleName || 'Viewer';
  let role = await Role.findOne({ roleName: defaultRoleName });
  if (!role) {
    role = await Role.findOne({ roleName: 'Viewer' });
  }
  if (!role) {
    throw new AppError('Default role is not configured for this tenant.', 500, 'ROLE_CONFIG_ERROR');
  }

  const passwordHash = await bcrypt.hash(payload.password, env.BCRYPT_ROUNDS);
  const created = await User.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    passwordHash,
    role: role._id,
    tenantId: String(tenant._id),
    status: 'active',
    jobTitle: payload.jobTitle || '',
    lastLoginAt: new Date(),
  });

  const populated = await User.findById(created._id)
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  const tokens = await issueSessionTokens({
    models,
    tenant,
    user: populated,
    userAgent,
  });

  return { user: sanitizeUserResponse(populated), ...tokens };
};

const loginUser = async ({ models, tenant, payload, userAgent = '' }) => {
  const { User } = models;
  const user = await User.findOne({ email: payload.email.toLowerCase() })
    .select('+passwordHash')
    .populate({ path: 'role', populate: { path: 'permissions' } });

  // Always compare against generic error message to prevent account enumeration
  if (!user || String(user.tenantId) !== String(tenant._id)) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await bcrypt.compare(payload.password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'active') {
    throw new AppError(
      `Your account is ${user.status}. Please contact your workspace administrator.`,
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueSessionTokens({
    models,
    tenant,
    user,
    userAgent,
    rememberMe: Boolean(payload.rememberMe),
  });

  return { user: sanitizeUserResponse(user), ...tokens };
};

const refreshSession = async ({ models, tenant, rawRefreshToken, userAgent = '' }) => {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required.', 401, 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (
    decoded.tokenType !== 'refresh' ||
    String(decoded.tenantId) !== String(tenant._id) ||
    String(decoded.subdomain).toLowerCase() !== String(tenant.subdomain).toLowerCase()
  ) {
    throw new AppError('Cross-tenant refresh token rejected.', 403, 'CROSS_TENANT_FORBIDDEN');
  }

  const { RefreshToken, User } = models;
  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    throw new AppError('Refresh token not recognized.', 401, 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: if a revoked token is presented again, revoke all tokens for the user
  if (stored.revokedAt) {
    await RefreshToken.updateMany(
      { userId: stored.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw new AppError(
      'Refresh token reuse detected. All sessions revoked for security.',
      401,
      'TOKEN_REUSE_DETECTED'
    );
  }

  if (stored.expiresAt < new Date()) {
    stored.revokedAt = new Date();
    await stored.save();
    throw new AppError('Refresh token expired. Please log in again.', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(stored.userId)
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  if (!user || user.status !== 'active' || String(user.tenantId) !== String(tenant._id)) {
    throw new AppError('User account unavailable.', 401, 'UNAUTHORIZED');
  }

  const newTokens = await issueSessionTokens({ models, tenant, user, userAgent });
  stored.revokedAt = new Date();
  stored.replacedByHash = hashToken(newTokens.refreshToken);
  await stored.save();

  return { user: sanitizeUserResponse(user), ...newTokens };
};

const logoutUser = async ({ models, rawRefreshToken }) => {
  if (!rawRefreshToken) return;
  const { RefreshToken } = models;
  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

const requestPasswordReset = async ({ models, tenant, email }) => {
  const { User, PasswordResetToken } = models;
  const user = await User.findOne({ email: email.toLowerCase(), tenantId: String(tenant._id) });

  // Generic response prevents email enumeration
  if (!user || user.status === 'deactivated') {
    return { sent: true };
  }

  const rawToken = generateRandomToken(32);
  const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000);

  await PasswordResetToken.create({
    userId: user._id,
    tenantId: String(tenant._id),
    tokenHash: hashToken(rawToken),
    expiresAt,
  });

  // Never expose reset token in production responses; email provider hooks in here
  return env.isProduction
    ? { sent: true }
    : {
        sent: true,
        devResetToken: rawToken,
        expiresAt,
        note: 'Exposed only in non-production environments for local/Postman testing.',
      };
};

const resetPassword = async ({ models, tenant, rawToken, newPassword }) => {
  const { PasswordResetToken, User, RefreshToken } = models;
  const record = await PasswordResetToken.findOne({
    tokenHash: hashToken(rawToken),
    tenantId: String(tenant._id),
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    throw new AppError('Reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
  }

  const user = await User.findById(record.userId);
  if (!user || String(user.tenantId) !== String(tenant._id)) {
    throw new AppError('Account not found for this reset token.', 404, 'USER_NOT_FOUND');
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  if (user.status === 'invited') {
    user.status = 'active';
  }
  await user.save();

  record.usedAt = new Date();
  await record.save();

  // Revoke existing sessions after password reset
  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  return { reset: true };
};

const changePassword = async ({ models, userId, currentPassword, newPassword }) => {
  const { User, RefreshToken } = models;
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CREDENTIALS');
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  await user.save();

  // Revoke old refresh tokens on password change
  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  return { updated: true };
};

const updateProfile = async ({ models, userId, payload }) => {
  const { User } = models;
  const updates = {};
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.jobTitle !== undefined) updates.jobTitle = payload.jobTitle;
  if (payload.avatarUrl !== undefined) updates.avatarUrl = payload.avatarUrl;

  const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true })
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }
  return sanitizeUserResponse(user);
};

module.exports = {
  sanitizeUserResponse,
  registerUser,
  loginUser,
  refreshSession,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  changePassword,
  updateProfile,
};
