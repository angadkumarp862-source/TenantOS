const rbacService = require('../services/rbacService');

const getPermissions = async (req, res, next) => {
  try {
    const permissions = await rbacService.listPermissions({
      models: req.models,
      tenantId: req.tenantId,
    });
    res.status(200).json({ success: true, data: permissions });
  } catch (err) {
    next(err);
  }
};

const getRoles = async (req, res, next) => {
  try {
    const roles = await rbacService.listRoles({
      models: req.models,
      tenantId: req.tenantId,
      search: req.query.search || '',
    });
    res.status(200).json({ success: true, data: roles });
  } catch (err) {
    next(err);
  }
};

const createRole = async (req, res, next) => {
  try {
    const role = await rbacService.createRole({
      models: req.models,
      tenantId: req.tenantId,
      payload: req.body,
      actorPermissions: req.permissions,
    });
    res.status(201).json({
      success: true,
      message: 'Role created successfully.',
      data: role,
    });
  } catch (err) {
    next(err);
  }
};

const updateRole = async (req, res, next) => {
  try {
    const role = await rbacService.updateRole({
      models: req.models,
      tenantId: req.tenantId,
      roleId: req.params.id,
      payload: req.body,
      actorPermissions: req.permissions,
    });
    res.status(200).json({
      success: true,
      message: 'Role updated successfully.',
      data: role,
    });
  } catch (err) {
    next(err);
  }
};

const deleteRole = async (req, res, next) => {
  try {
    const result = await rbacService.deleteRole({
      models: req.models,
      tenantId: req.tenantId,
      roleId: req.params.id,
    });
    res.status(200).json({
      success: true,
      message: 'Role deleted successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPermissions,
  getRoles,
  createRole,
  updateRole,
  deleteRole,
};
