const env = require('../config/env');

const stripPort = (host) => String(host || '').split(':')[0].trim().toLowerCase();

const isBareHost = (hostname) =>
  !hostname ||
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '::1';

/**
 * Extract tenant subdomain from incoming Express request hostname.
 * Security rule:
 *  - When a real subdomain host is present (e.g. abc.127.0.0.1.nip.io), ALWAYS use the host.
 *  - Only allow X-Tenant-Subdomain header when the request hits a bare local host
 *    (localhost / 127.0.0.1) for Postman / local dev testing. Never trust it on real hosts.
 */
const extractSubdomainFromRequest = (req) => {
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || req.hostname || '';
  // Handle comma-separated proxy host headers
  const primaryHost = String(rawHost).split(',')[0].trim();
  const hostname = stripPort(primaryHost);

  if (hostname) {
    // Check configured allowed base domains (longest match first for specificity)
    const sortedDomains = [...env.ALLOWED_BASE_DOMAINS].sort((a, b) => b.length - a.length);

    for (const base of sortedDomains) {
      if (hostname === base) {
        // Exact base domain without tenant prefix
        break;
      }
      const suffix = `.${base}`;
      if (hostname.endsWith(suffix)) {
        const sub = hostname.slice(0, -suffix.length);
        // Reject nested subdomains like a.b.tenantos.com safely
        if (sub && !sub.includes('.')) {
          return { subdomain: sub, source: 'hostname', hostname };
        }
        return { subdomain: null, source: 'hostname', hostname, invalidNested: true };
      }
    }
  }

  // Fallback header ONLY on bare local hosts (Postman / API testing / localhost dev)
  if (isBareHost(hostname) && !env.isProduction) {
    const headerSubdomain = String(req.headers['x-tenant-subdomain'] || '').trim().toLowerCase();
    if (headerSubdomain) {
      return { subdomain: headerSubdomain, source: 'header', hostname };
    }
  }

  return { subdomain: null, source: 'none', hostname };
};

module.exports = {
  extractSubdomainFromRequest,
  stripPort,
  isBareHost,
};
