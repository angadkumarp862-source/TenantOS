const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const signAccessToken = ({ userId, tenantId, subdomain, roleId, roleName, email }) =>
  jwt.sign(
    {
      sub: String(userId),
      tenantId: String(tenantId),
      subdomain,
      roleId: roleId ? String(roleId) : null,
      roleName,
      email,
      tokenType: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );

const signRefreshToken = ({ userId, tenantId, subdomain, jti }) =>
  jwt.sign(
    {
      sub: String(userId),
      tenantId: String(tenantId),
      subdomain,
      jti,
      tokenType: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );

const verifyAccessToken = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET);

const verifyRefreshToken = (token) => jwt.verify(token, env.JWT_REFRESH_SECRET);

const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

const generateRandomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

const parseDurationToMs = (duration) => {
  const match = String(duration || '7d').match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = parseInt(match[1], 10);
  const unitMap = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * unitMap[match[2]];
};

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  generateRandomToken,
  parseDurationToMs,
};
