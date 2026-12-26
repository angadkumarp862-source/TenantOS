const { verifyAccessToken } = require('../utils/tokens');
const AppError = require('../utils/AppError');

/**
 * Verify Bearer JWT access token AND ensure strict tenant binding.
 * A token issued for Tenant A will ALWAYS be rejected when presented against Tenant B.
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED'));
    }

    const payload = verifyAccessToken(token);

    if (payload.tokenType !== 'access') {
      return next(new AppError('Invalid token type.', 401, 'INVALID_TOKEN'));
    }

    // Strict cross-tenant JWT check
    if (
      String(payload.tenantId) !== String(req.tenant._id) ||
      String(payload.subdomain).toLowerCase() !== String(req.tenant.subdomain).toLowerCase()
    ) {
      return next(
        new AppError(
          'Cross-tenant access denied. Token does not belong to this workspace.',
          403,
          'CROSS_TENANT_FORBIDDEN'
        )
      );
    }

    const { User } = req.models;
    const user = await User.findById(payload.sub)
      .populate({
        path: 'role',
        populate: { path: 'permissions' },
      })
      .lean();

    if (!user) {
      return next(new AppError('Authenticated user no longer exists.', 401, 'UNAUTHORIZED'));
    }

    if (String(user.tenantId) !== String(req.tenant._id)) {
      return next(new AppError('User tenant mismatch detected.', 403, 'CROSS_TENANT_FORBIDDEN'));
    }

    if (user.status !== 'active') {
      return next(
        new AppError(`Account is ${user.status}. Contact your administrator.`, 403, 'ACCOUNT_INACTIVE')
      );
    }

    const permissions = (user.role?.permissions || [])
      .map((p) => p.permissionName)
      .filter(Boolean);

    req.user = user;
    req.userId = String(user._id);
    req.userRole = user.role;
    req.permissions = new Set(permissions);

    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = authenticate;
