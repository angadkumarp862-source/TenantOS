const AppError = require('../utils/AppError');

const normalizePermission = (perm) => {
  if (typeof perm === 'string') return perm.trim().toLowerCase();
  if (perm && perm.subject && perm.action) {
    const resource = perm.resource || perm.subject;
    return `${String(resource).trim().toLowerCase()}:${String(perm.action).trim().toLowerCase()}`;
  }
  return '';
};

/**
 * Dynamic RBAC Authorization Middleware.
 * Verifies user is authenticated and their tenant-scoped role grants the required permission.
 * Returns HTTP 401 if unauthenticated, HTTP 403 if insufficient permission.
 */
const authorize = (requiredPermission) => {
  const normalized = normalizePermission(requiredPermission);

  return (req, res, next) => {
    if (!req.user || !req.permissions) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }

    if (!req.tenant) {
      return next(new AppError('Tenant context missing.', 403, 'TENANT_CONTEXT_MISSING'));
    }

    if (req.permissions.has(normalized)) {
      return next();
    }

    return next(
      new AppError(
        `Access denied. Missing required permission: ${normalized}`,
        403,
        'FORBIDDEN'
      )
    );
  };
};

const authorizeAny = (requiredPermissions = []) => {
  const normalizedList = requiredPermissions.map(normalizePermission).filter(Boolean);

  return (req, res, next) => {
    if (!req.user || !req.permissions) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }

    const allowed = normalizedList.some((perm) => req.permissions.has(perm));
    if (allowed) {
      return next();
    }

    return next(
      new AppError(
        `Access denied. Requires one of: ${normalizedList.join(', ')}`,
        403,
        'FORBIDDEN'
      )
    );
  };
};

module.exports = {
  authorize,
  authorizeAny,
};
