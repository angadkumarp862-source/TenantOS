const mongoose = require('mongoose');
const {
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  PLATFORM_PERMISSION_NAMES,
} = require('../config/permissions');
const { escapeRegex } = require('../utils/sanitize');
const AppError = require('../utils/AppError');

/**
 * Idempotently seed canonical permissions and default roles in a tenant database.
 */
const ensureTenantRbacSeeded = async (models, tenantId) => {
  const { Permission, Role } = models;

  // Upsert default permissions
  for (const perm of DEFAULT_PERMISSIONS) {
    await Permission.updateOne(
      { permissionName: perm.permissionName },
      { $setOnInsert: { ...perm, isSystem: true } },
      { upsert: true }
    );
  }

  const allPermissions = await Permission.find({}).lean();
  const permIdByName = new Map(allPermissions.map((p) => [p.permissionName, p._id]));

  // Upsert default roles
  for (const roleDef of DEFAULT_ROLES) {
    const permissionIds = roleDef.permissions
      .map((name) => permIdByName.get(name))
      .filter(Boolean);

    await Role.updateOne(
      { roleName: roleDef.roleName },
      {
        $setOnInsert: {
          roleName: roleDef.roleName,
          description: roleDef.description,
          permissions: permissionIds,
          tenantId: String(tenantId),
          isSystem: roleDef.isSystem,
        },
      },
      { upsert: true }
    );
  }
};

const listPermissions = async ({ models, tenantId }) => {
  await ensureTenantRbacSeeded(models, tenantId);
  const { Permission } = models;
  return Permission.find({}).sort({ resource: 1, action: 1 }).lean();
};

const listRoles = async ({ models, tenantId, search = '' }) => {
  await ensureTenantRbacSeeded(models, tenantId);
  const { Role, User } = models;

  const filter = { tenantId: String(tenantId) };
  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ roleName: rx }, { description: rx }];
  }

  const roles = await Role.find(filter)
    .populate('permissions')
    .sort({ isSystem: -1, roleName: 1 })
    .lean();

  // Attach user count per role
  const counts = await User.aggregate([
    { $match: { tenantId: String(tenantId) } },
    { $group: { _id: '$role', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return roles.map((role) => ({
    ...role,
    id: String(role._id),
    userCount: countMap.get(String(role._id)) || 0,
  }));
};

const resolvePermissionIds = async ({ models, permissionKeys = [], actorPermissions }) => {
  if (!permissionKeys.length) return [];

  const { Permission } = models;
  const objectIds = permissionKeys.filter((k) => mongoose.Types.ObjectId.isValid(k));
  const names = permissionKeys
    .filter((k) => !mongoose.Types.ObjectId.isValid(k))
    .map((k) => String(k).trim().toLowerCase());

  const query = { $or: [] };
  if (objectIds.length) query.$or.push({ _id: { $in: objectIds } });
  if (names.length) query.$or.push({ permissionName: { $in: names } });

  const docs = await Permission.find(query).lean();

  // Privilege escalation protection: non-Super Admins cannot grant platform:* permissions
  const actorCanManagePlatform = actorPermissions?.has('platform:manage');
  for (const perm of docs) {
    if (PLATFORM_PERMISSION_NAMES.has(perm.permissionName) && !actorCanManagePlatform) {
      throw new AppError(
        `Privilege escalation blocked: cannot assign platform permission "${perm.permissionName}".`,
        403,
        'PRIVILEGE_ESCALATION_BLOCKED'
      );
    }
    if (!actorCanManagePlatform && actorPermissions && !actorPermissions.has(perm.permissionName)) {
      throw new AppError(
        `Privilege escalation blocked: you cannot grant permission "${perm.permissionName}" that you do not possess.`,
        403,
        'PRIVILEGE_ESCALATION_BLOCKED'
      );
    }
  }

  return docs.map((d) => d._id);
};

const createRole = async ({ models, tenantId, payload, actorPermissions }) => {
  await ensureTenantRbacSeeded(models, tenantId);
  const { Role } = models;

  const duplicate = await Role.findOne({
    roleName: new RegExp(`^${escapeRegex(payload.roleName)}$`, 'i'),
    tenantId: String(tenantId),
  }).lean();

  if (duplicate) {
    throw new AppError(`Role "${payload.roleName}" already exists.`, 409, 'DUPLICATE_ROLE');
  }

  const permissionIds = await resolvePermissionIds({
    models,
    permissionKeys: payload.permissions || [],
    actorPermissions,
  });

  const created = await Role.create({
    roleName: payload.roleName,
    description: payload.description || '',
    permissions: permissionIds,
    tenantId: String(tenantId),
    isSystem: false,
  });

  return Role.findById(created._id).populate('permissions').lean();
};

const updateRole = async ({ models, tenantId, roleId, payload, actorPermissions }) => {
  const { Role } = models;
  const role = await Role.findOne({ _id: roleId, tenantId: String(tenantId) }).populate('permissions');

  if (!role) {
    throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
  }

  const actorCanManagePlatform = actorPermissions?.has('platform:manage');
  if (role.roleName === 'Super Admin' && !actorCanManagePlatform) {
    throw new AppError(
      'Only a Super Admin can modify the Super Admin role.',
      403,
      'PRIVILEGE_ESCALATION_BLOCKED'
    );
  }

  if (role.isSystem && payload.roleName && payload.roleName !== role.roleName) {
    throw new AppError('System role names cannot be changed.', 400, 'SYSTEM_ROLE_PROTECTED');
  }

  if (payload.roleName && payload.roleName !== role.roleName) {
    const duplicate = await Role.findOne({
      _id: { $ne: role._id },
      roleName: new RegExp(`^${escapeRegex(payload.roleName)}$`, 'i'),
      tenantId: String(tenantId),
    }).lean();
    if (duplicate) {
      throw new AppError(`Role "${payload.roleName}" already exists.`, 409, 'DUPLICATE_ROLE');
    }
    role.roleName = payload.roleName;
  }

  if (payload.description !== undefined) {
    role.description = payload.description;
  }

  if (payload.permissions !== undefined) {
    role.permissions = await resolvePermissionIds({
      models,
      permissionKeys: payload.permissions,
      actorPermissions,
    });
  }

  await role.save();
  return Role.findById(role._id).populate('permissions').lean();
};

const deleteRole = async ({ models, tenantId, roleId }) => {
  const { Role, User } = models;
  const role = await Role.findOne({ _id: roleId, tenantId: String(tenantId) });

  if (!role) {
    throw new AppError('Role not found.', 404, 'ROLE_NOT_FOUND');
  }

  if (role.isSystem) {
    throw new AppError('System roles cannot be deleted.', 400, 'SYSTEM_ROLE_PROTECTED');
  }

  const assignedCount = await User.countDocuments({ role: role._id, tenantId: String(tenantId) });
  if (assignedCount > 0) {
    throw new AppError(
      `Cannot delete role "${role.roleName}" while ${assignedCount} user(s) are assigned to it.`,
      409,
      'ROLE_IN_USE'
    );
  }

  await role.deleteOne();
  return { deleted: true, id: String(role._id) };
};

module.exports = {
  ensureTenantRbacSeeded,
  listPermissions,
  listRoles,
  createRole,
  updateRole,
  deleteRole,
};
