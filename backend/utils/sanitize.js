const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const DB_NAME_REGEX = /^tenant_[a-z0-9_]{2,48}$/;
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'admin',
  'app',
  'mail',
  'smtp',
  'ftp',
  'status',
  'docs',
  'cdn',
  'static',
  'billing',
]);

// Recursively strip MongoDB operator keys ($..., a.b) to prevent NoSQL injection
const sanitizeObject = (input) => {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObject(item));
  }
  if (typeof input === 'object') {
    const cleaned = {};
    for (const [key, value] of Object.entries(input)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleaned[key] = sanitizeObject(value);
    }
    return cleaned;
  }
  return input;
};

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidSubdomain = (subdomain) =>
  typeof subdomain === 'string' &&
  SUBDOMAIN_REGEX.test(subdomain) &&
  !RESERVED_SUBDOMAINS.has(subdomain);

const isValidTenantDatabaseName = (dbName) =>
  typeof dbName === 'string' && DB_NAME_REGEX.test(dbName);

const isValidHexColor = (color) => typeof color === 'string' && HEX_COLOR_REGEX.test(color);

const isSafeUrl = (url) => {
  if (!url || typeof url !== 'string') return true;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return ['https:', 'http:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

module.exports = {
  SUBDOMAIN_REGEX,
  DB_NAME_REGEX,
  HEX_COLOR_REGEX,
  RESERVED_SUBDOMAINS,
  sanitizeObject,
  escapeRegex,
  isValidSubdomain,
  isValidTenantDatabaseName,
  isValidHexColor,
  isSafeUrl,
};
