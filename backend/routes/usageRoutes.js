const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const usageController = require('../controllers/usageController');

const router = express.Router();

router.use(tenantResolver, tenantDatabase, authenticate, usageTracker);

router.get('/summary', authorize('usage:read'), usageController.getUsageSummary);

module.exports = router;
