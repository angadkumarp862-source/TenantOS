const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const billingController = require('../controllers/billingController');
const { validateBody, checkoutSchema } = require('../utils/validation');

const router = express.Router();

router.get('/plans', billingController.getPlans);

router.use(tenantResolver, tenantDatabase, authenticate, usageTracker);

router.get('/overview', authorize('billing:read'), billingController.getOverview);
router.post(
  '/checkout',
  authorize('billing:update'),
  validateBody(checkoutSchema),
  billingController.createCheckout
);
router.post('/portal', authorize('billing:update'), billingController.createPortal);
router.post('/cancel', authorize('billing:update'), billingController.cancelSubscription);
router.post('/sync-usage', authorize('usage:manage'), billingController.syncUsage);

module.exports = router;
