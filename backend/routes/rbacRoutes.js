const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const rbacController = require('../controllers/rbacController');
const { validateBody, createRoleSchema, updateRoleSchema } = require('../utils/validation');

const router = express.Router();

router.use(tenantResolver, tenantDatabase, authenticate, usageTracker);

router.get('/permissions', authorize('roles:read'), rbacController.getPermissions);
router.get('/roles', authorize('roles:read'), rbacController.getRoles);
router.post('/roles', authorize('roles:create'), validateBody(createRoleSchema), rbacController.createRole);
router.patch('/roles/:id', authorize('roles:update'), validateBody(updateRoleSchema), rbacController.updateRole);
router.delete('/roles/:id', authorize('roles:delete'), rbacController.deleteRole);

module.exports = router;
