const DEFAULT_BASE_DOMAINS = [
  '127.0.0.1.nip.io',
  'lvh.me',
  'tenantos.com',
  'localhost',
];

const getConfiguredBaseDomains = () => {
  const fromEnv = import.meta.env.VITE_BASE_DOMAIN
    ? [import.meta.env.VITE_BASE_DOMAIN.toLowerCase()]
    : [];
  return [...new Set([...fromEnv, ...DEFAULT_BASE_DOMAINS])].sort((a, b) => b.length - a.length);
};

/**
 * Dynamically extract tenant subdomain from window.location.hostname.
 * Also supports ?tenant=<slug> ONLY when running on bare localhost/127.0.0.1 for easy dev testing.
 */
export const detectTenantSubdomain = () => {
  const hostname = window.location.hostname.toLowerCase();
  const baseDomains = getConfiguredBaseDomains();

  for (const base of baseDomains) {
    if (hostname === base) break;
    const suffix = `.${base}`;
    if (hostname.endsWith(suffix)) {
      const sub = hostname.slice(0, -suffix.length);
      if (sub && !sub.includes('.')) {
        return { subdomain: sub, source: 'hostname', hostname };
      }
      return { subdomain: null, source: 'hostname', hostname, invalidNested: true };
    }
  }

  // Dev fallback for bare localhost?tenant=abc
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    const params = new URLSearchParams(window.location.search);
    const queryTenant = params.get('tenant');
    if (queryTenant) {
      const clean = queryTenant.trim().toLowerCase();
      sessionStorage.setItem('tenantos_dev_subdomain', clean);
      return { subdomain: clean, source: 'query', hostname };
    }
    const stored = sessionStorage.getItem('tenantos_dev_subdomain');
    if (stored) {
      return { subdomain: stored, source: 'session', hostname };
    }
  }

  return { subdomain: null, source: 'none', hostname };
};

export const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, '');
  }
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:5000/api`;
};

export const buildTenantUrl = (subdomain, path = '/login') => {
  const { protocol, port } = window.location;
  const baseDomain = import.meta.env.VITE_BASE_DOMAIN || '127.0.0.1.nip.io';
  const portSegment = port ? `:${port}` : '';
  return `${protocol}//${subdomain}.${baseDomain}${portSegment}${path}`;
};

export const formatNumber = (value) => new Intl.NumberFormat('en-US').format(Number(value || 0));

export const formatCurrency = (value, currency = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
  }).format(Number(value || 0));

export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getInitials = (name = '') =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'TO';
