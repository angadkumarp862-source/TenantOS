const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const userController = require('../controllers/userController');
const {
  validateBody,
  createUserSchema,
  inviteUserSchema,
  updateUserSchema,
} = require('../utils/validation');

const router = express.Router();

router.use(tenantResolver, tenantDatabase, authenticate, usageTracker);

router.get('/', authorize('users:read'), userController.listUsers);
router.get('/:id', authorize('users:read'), userController.getUser);
router.post('/', authorize('users:create'), validateBody(createUserSchema), userController.createUser);
router.post('/invite', authorize('users:create'), validateBody(inviteUserSchema), userController.inviteUser);
router.patch('/:id', authorize('users:update'), validateBody(updateUserSchema), userController.updateUser);
router.delete('/:id', authorize('users:delete'), userController.deleteUser);

module.exports = router;
