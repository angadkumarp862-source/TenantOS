const usageService = require('../services/usageService');

const IGNORED_PATH_PREFIXES = [
  '/api/health',
  '/api/tenant/health',
  '/api/billing/webhook',
];

const usageTracker = (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const fullPath = req.originalUrl.split('?')[0];
  if (IGNORED_PATH_PREFIXES.some((prefix) => fullPath.startsWith(prefix))) {
    return next();
  }

  res.on('finish', () => {
    if (!req.tenant || !req.models?.UsageLog) return;
    if (req.tenant.settings?.usageTrackingEnabled === false) return;

    // Normalize dynamic MongoDB ObjectIds in endpoints to keep analytics clean
    const normalizedEndpoint = fullPath.replace(/[0-9a-fA-F]{24}/g, ':id');

    usageService
      .recordApiRequest({
        UsageLog: req.models.UsageLog,
        tenantId: String(req.tenant._id),
        endpoint: normalizedEndpoint,
        method: req.method,
        statusCode: res.statusCode,
        userId: req.userId || null,
        billable: res.statusCode < 500,
      })
      .catch(() => {
        // Usage tracking failures must never break API responses
      });
  });

  return next();
};

module.exports = usageTracker;
