const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const tenantController = require('../controllers/tenantController');
const {
  validateBody,
  updateBrandingSchema,
  updateSettingsSchema,
  updateTenantStatusSchema,
} = require('../utils/validation');

const router = express.Router();

// All tenant routes require verified subdomain resolution
router.use(tenantResolver);

// Public tenant metadata & branding for login screen / wildcard UI
router.get('/me', tenantController.getTenantMe);
router.get('/branding', tenantController.getTenantBranding);

// Attach pooled tenant database connection for DB-backed routes
router.use(tenantDatabase);
router.get('/health', tenantController.getTenantHealth);

// Authenticated tenant endpoints
router.use(authenticate, usageTracker);

router.get('/dashboard/stats', authorize('reports:read'), tenantController.getDashboardStats);
router.get('/settings', authorize('settings:read'), tenantController.getTenantSettings);
router.patch(
  '/branding',
  authorize('settings:update'),
  validateBody(updateBrandingSchema),
  tenantController.updateTenantBranding
);
router.patch(
  '/settings',
  authorize('settings:update'),
  validateBody(updateSettingsSchema),
  tenantController.updateTenantSettings
);

// Super Admin platform routes
router.get('/platform/tenants', authorize('platform:read'), tenantController.listAllTenants);
router.patch(
  '/platform/tenants/:id/status',
  authorize('platform:manage'),
  validateBody(updateTenantStatusSchema),
  tenantController.updateTenantStatus
);

module.exports = router;
