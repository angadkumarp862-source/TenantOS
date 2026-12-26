const { getTenantConnection } = require('../config/tenantDB');
const { registerTenantModels } = require('../models/tenantModels');
const AppError = require('../utils/AppError');

/**
 * Dynamic Tenant Database middleware.
 * Depends on tenantResolver running first to populate verified req.tenant.
 * Establishes or reuses the pooled Mongoose connection and attaches req.db & req.models.
 */
const tenantDatabase = async (req, res, next) => {
  try {
    if (!req.tenant || !req.tenant.databaseName) {
      return next(
        new AppError(
          'Verified tenant context is required before opening a tenant database.',
          500,
          'TENANT_CONTEXT_MISSING'
        )
      );
    }

    const conn = await getTenantConnection(req.tenant.databaseName);
    req.db = conn;
    req.models = registerTenantModels(conn);
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = tenantDatabase;
