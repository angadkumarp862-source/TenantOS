const bcrypt = require('bcryptjs');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');
const { generateRandomToken, hashToken } = require('../utils/tokens');
const { sanitizeUserResponse } = require('./authService');

const listUsers = async ({
  models,
  tenantId,
  search = '',
  roleId = '',
  status = '',
  page = 1,
  limit = 20,
}) => {
  const { User } = models;
  const filter = { tenantId: String(tenantId) };

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
  }
  if (roleId) filter.role = roleId;
  if (status && ['active', 'invited', 'deactivated'].includes(status)) {
    filter.status = status;
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate({ path: 'role', populate: { path: 'permissions' } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(sanitizeUserResponse),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit) || 1,
    },
  };
};

const getUserById = async ({ models, tenantId, userId }) => {
  const { User } = models;
  const user = await User.findOne({ _id: userId, tenantId: String(tenantId) })
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  if (!user) {
    throw new AppError('User not found in this tenant workspace.', 404, 'USER_NOT_FOUND');
  }
  return sanitizeUserResponse(user);
};

const ensureRoleAllowed = async ({ models, tenantId, roleId, actorPermissions }) => {
  const { Role } = models;
  const role = await Role.findOne({ _id: roleId, tenantId: String(tenantId) }).populate('permissions');
  if (!role) {
    throw new AppError('Selected role not found in this tenant workspace.', 404, 'ROLE_NOT_FOUND');
  }

  if (role.roleName === 'Super Admin' && !actorPermissions?.has('platform:manage')) {
    throw new AppError(
      'Privilege escalation blocked: only Super Admin can assign the Super Admin role.',
      403,
      'PRIVILEGE_ESCALATION_BLOCKED'
    );
  }
  return role;
};

const createUser = async ({ models, tenantId, payload, actorPermissions }) => {
  const { User } = models;
  const role = await ensureRoleAllowed({
    models,
    tenantId,
    roleId: payload.roleId,
    actorPermissions,
  });

  const existing = await User.findOne({ email: payload.email.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('A user with this email already exists in this workspace.', 409, 'EMAIL_EXISTS');
  }

  const rawPassword = payload.password || `${generateRandomToken(12)}Aa1!`;
  const passwordHash = await bcrypt.hash(rawPassword, env.BCRYPT_ROUNDS);

  const created = await User.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    passwordHash,
    role: role._id,
    tenantId: String(tenantId),
    jobTitle: payload.jobTitle || '',
    status: payload.status || 'active',
  });

  const populated = await User.findById(created._id)
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  return sanitizeUserResponse(populated);
};

const inviteUser = async ({ models, tenantId, payload, actorPermissions }) => {
  const { User, PasswordResetToken } = models;
  const role = await ensureRoleAllowed({
    models,
    tenantId,
    roleId: payload.roleId,
    actorPermissions,
  });

  const existing = await User.findOne({ email: payload.email.toLowerCase() }).lean();
  if (existing) {
    throw new AppError('A user with this email already exists in this workspace.', 409, 'EMAIL_EXISTS');
  }

  const placeholderPassword = `${generateRandomToken(18)}Aa1!`;
  const passwordHash = await bcrypt.hash(placeholderPassword, env.BCRYPT_ROUNDS);

  const user = await User.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    passwordHash,
    role: role._id,
    tenantId: String(tenantId),
    jobTitle: payload.jobTitle || '',
    status: 'invited',
  });

  const inviteToken = generateRandomToken(32);
  await PasswordResetToken.create({
    userId: user._id,
    tenantId: String(tenantId),
    tokenHash: hashToken(inviteToken),
    expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
  });

  const populated = await User.findById(user._id)
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();

  return {
    user: sanitizeUserResponse(populated),
    ...(env.isProduction ? {} : { devInviteToken: inviteToken }),
  };
};

const updateUser = async ({ models, tenantId, userId, payload, actorId, actorPermissions }) => {
  const { User, Role } = models;
  const user = await User.findOne({ _id: userId, tenantId: String(tenantId) }).populate('role');
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  if (user.role?.roleName === 'Super Admin' && !actorPermissions?.has('platform:manage')) {
    throw new AppError(
      'Privilege escalation blocked: cannot modify a Super Admin account.',
      403,
      'PRIVILEGE_ESCALATION_BLOCKED'
    );
  }

  if (payload.name !== undefined) user.name = payload.name;
  if (payload.jobTitle !== undefined) user.jobTitle = payload.jobTitle;

  if (payload.roleId !== undefined) {
    const newRole = await ensureRoleAllowed({
      models,
      tenantId,
      roleId: payload.roleId,
      actorPermissions,
    });
    if (String(user._id) === String(actorId) && user.role?.roleName === 'Tenant Admin' && newRole.roleName !== 'Tenant Admin') {
      throw new AppError('You cannot remove your own Tenant Admin role.', 400, 'SELF_DEMOTION_BLOCKED');
    }
    user.role = newRole._id;
  }

  if (payload.status !== undefined) {
    if (String(user._id) === String(actorId) && payload.status === 'deactivated') {
      throw new AppError('You cannot deactivate your own account.', 400, 'SELF_DEACTIVATION_BLOCKED');
    }
    // Prevent deactivating last active admin
    if (payload.status === 'deactivated' && ['Tenant Admin', 'Super Admin'].includes(user.role?.roleName)) {
      const adminRoles = await Role.find({
        tenantId: String(tenantId),
        roleName: { $in: ['Tenant Admin', 'Super Admin'] },
      }).select('_id');
      const activeAdmins = await User.countDocuments({
        tenantId: String(tenantId),
        status: 'active',
        role: { $in: adminRoles.map((r) => r._id) },
      });
      if (activeAdmins <= 1) {
        throw new AppError('Cannot deactivate the last active administrator.', 400, 'LAST_ADMIN_PROTECTED');
      }
    }
    user.status = payload.status;
  }

  await user.save();

  const updated = await User.findById(user._id)
    .populate({ path: 'role', populate: { path: 'permissions' } })
    .lean();
  return sanitizeUserResponse(updated);
};

const deleteUser = async ({ models, tenantId, userId, actorId, actorPermissions }) => {
  const { User, Role, RefreshToken } = models;
  if (String(userId) === String(actorId)) {
    throw new AppError('You cannot delete your own account.', 400, 'SELF_DELETE_BLOCKED');
  }

  const user = await User.findOne({ _id: userId, tenantId: String(tenantId) }).populate('role');
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  if (user.role?.roleName === 'Super Admin' && !actorPermissions?.has('platform:manage')) {
    throw new AppError(
      'Privilege escalation blocked: cannot delete a Super Admin account.',
      403,
      'PRIVILEGE_ESCALATION_BLOCKED'
    );
  }

  if (['Tenant Admin', 'Super Admin'].includes(user.role?.roleName)) {
    const adminRoles = await Role.find({
      tenantId: String(tenantId),
      roleName: { $in: ['Tenant Admin', 'Super Admin'] },
    }).select('_id');
    const activeAdmins = await User.countDocuments({
      tenantId: String(tenantId),
      status: 'active',
      role: { $in: adminRoles.map((r) => r._id) },
    });
    if (activeAdmins <= 1 && user.status === 'active') {
      throw new AppError('Cannot delete the last active administrator.', 400, 'LAST_ADMIN_PROTECTED');
    }
  }

  await RefreshToken.deleteMany({ userId: user._id });
  await user.deleteOne();

  return { deleted: true, id: String(userId) };
};

module.exports = {
  listUsers,
  getUserById,
  createUser,
  inviteUser,
  updateUser,
  deleteUser,
};
