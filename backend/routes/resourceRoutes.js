const express = require('express');
const tenantResolver = require('../middleware/tenantResolver');
const tenantDatabase = require('../middleware/tenantDatabase');
const authenticate = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const usageTracker = require('../middleware/usageTracker');
const resourceController = require('../controllers/resourceController');
const {
  validateBody,
  createEmployeeSchema,
  updateEmployeeSchema,
  createDocumentSchema,
  updateDocumentSchema,
} = require('../utils/validation');

const employeeRouter = express.Router();
employeeRouter.use(tenantResolver, tenantDatabase, authenticate, usageTracker);
employeeRouter.get('/', authorize('users:read'), resourceController.listEmployees);
employeeRouter.get('/stats', authorize('users:read'), resourceController.getEmployeeStats);
employeeRouter.get('/export', authorize('users:read'), resourceController.exportEmployeesCsv);
employeeRouter.post(
  '/',
  authorize('users:create'),
  validateBody(createEmployeeSchema),
  resourceController.createEmployee
);
employeeRouter.patch(
  '/:id',
  authorize('users:update'),
  validateBody(updateEmployeeSchema),
  resourceController.updateEmployee
);
employeeRouter.delete('/:id', authorize('users:delete'), resourceController.deleteEmployee);

const documentRouter = express.Router();
documentRouter.use(tenantResolver, tenantDatabase, authenticate, usageTracker);
documentRouter.get('/', authorize('reports:read'), resourceController.listDocuments);
documentRouter.get('/stats', authorize('reports:read'), resourceController.getDocumentStats);
documentRouter.get('/export', authorize('reports:read'), resourceController.exportDocumentsCsv);
documentRouter.post(
  '/',
  authorize('settings:update'),
  validateBody(createDocumentSchema),
  resourceController.createDocument
);
documentRouter.patch(
  '/:id',
  authorize('settings:update'),
  validateBody(updateDocumentSchema),
  resourceController.updateDocument
);
documentRouter.delete('/:id', authorize('settings:update'), resourceController.deleteDocument);

module.exports = {
  employeeRouter,
  documentRouter,
};
