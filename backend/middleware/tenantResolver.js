const { getMasterConnection } = require('../config/masterDB');
const { getMasterModels } = require('../models/masterModels');
const { extractSubdomainFromRequest } = require('../utils/subdomain');
const { isValidSubdomain } = require('../utils/sanitize');
const AppError = require('../utils/AppError');

/**
 * Resolve and validate the current tenant from the incoming request hostname.
 * Always verifies against the master database (tenantos_master) and checks active status.
 * Attaches verified tenant record to req.tenant.
 */
const tenantResolver = async (req, res, next) => {
  try {
    const { subdomain, invalidNested, source } = extractSubdomainFromRequest(req);

    if (invalidNested) {
      return next(
        new AppError(
          'Invalid nested subdomain format.',
          400,
          'INVALID_SUBDOMAIN'
        )
      );
    }

    if (!subdomain) {
      return next(
        new AppError(
          'Tenant subdomain could not be identified from request host.',
          400,
          'TENANT_SUBDOMAIN_REQUIRED'
        )
      );
    }

    if (!isValidSubdomain(subdomain)) {
      return next(
        new AppError(
          `Invalid or reserved tenant subdomain: "${subdomain}".`,
          400,
          'INVALID_SUBDOMAIN'
        )
      );
    }

    const masterConn = getMasterConnection();
    const { Tenant } = getMasterModels(masterConn);

    const tenant = await Tenant.findOne({ subdomain }).lean();

    if (!tenant) {
      return next(
        new AppError(
          `Tenant "${subdomain}" was not found.`,
          404,
          'TENANT_NOT_FOUND'
        )
      );
    }

    if (tenant.status !== 'active') {
      return next(
        new AppError(
          `Tenant "${tenant.companyName}" is currently ${tenant.status}.`,
          403,
          'TENANT_INACTIVE'
        )
      );
    }

    req.tenant = tenant;
    req.tenantId = String(tenant._id);
    req.tenantResolutionSource = source;

    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = tenantResolver;
