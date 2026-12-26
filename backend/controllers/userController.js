const userService = require('../services/userService');

const listUsers = async (req, res, next) => {
  try {
    const result = await userService.listUsers({
      models: req.models,
      tenantId: req.tenantId,
      search: req.query.search || '',
      roleId: req.query.roleId || '',
      status: req.query.status || '',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const getUser = async (req, res, next) => {
  try {
    const user = await userService.getUserById({
      models: req.models,
      tenantId: req.tenantId,
      userId: req.params.id,
    });
    res.status(200).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

const createUser = async (req, res, next) => {
  try {
    const user = await userService.createUser({
      models: req.models,
      tenantId: req.tenantId,
      payload: req.body,
      actorPermissions: req.permissions,
    });
    res.status(201).json({
      success: true,
      message: 'User created successfully.',
      data: user,
    });
  } catch (err) {
    next(err);
  }
};

const inviteUser = async (req, res, next) => {
  try {
    const result = await userService.inviteUser({
      models: req.models,
      tenantId: req.tenantId,
      payload: req.body,
      actorPermissions: req.permissions,
    });
    res.status(201).json({
      success: true,
      message: 'Invitation created successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const user = await userService.updateUser({
      models: req.models,
      tenantId: req.tenantId,
      userId: req.params.id,
      payload: req.body,
      actorId: req.userId,
      actorPermissions: req.permissions,
    });
    res.status(200).json({
      success: true,
      message: 'User updated successfully.',
      data: user,
    });
  } catch (err) {
    next(err);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const result = await userService.deleteUser({
      models: req.models,
      tenantId: req.tenantId,
      userId: req.params.id,
      actorId: req.userId,
      actorPermissions: req.permissions,
    });
    res.status(200).json({
      success: true,
      message: 'User deleted successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listUsers,
  getUser,
  createUser,
  inviteUser,
  updateUser,
  deleteUser,
};
