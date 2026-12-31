const { escapeRegex } = require('../utils/sanitize');
const AppError = require('../utils/AppError');

// ==================== EMPLOYEES (Isolated per-tenant collection) ====================

const listEmployees = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const filter = { tenantId: req.tenantId };

    if (req.query.search && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ fullName: rx }, { email: rx }, { department: rx }, { designation: rx }];
    }
    if (req.query.department && req.query.department.trim()) {
      filter.department = new RegExp(`^${escapeRegex(req.query.department.trim())}$`, 'i');
    }
    if (req.query.status && ['active', 'inactive'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const employees = await Employee.find(filter).sort({ createdAt: -1 }).lean();
    res.status(200).json({
      success: true,
      data: employees.map((emp) => ({
        id: String(emp._id),
        fullName: emp.fullName,
        email: emp.email,
        department: emp.department,
        designation: emp.designation,
        status: emp.status,
        tenantId: emp.tenantId,
        createdAt: emp.createdAt,
        updatedAt: emp.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
};

const createEmployee = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const existing = await Employee.findOne({
      tenantId: req.tenantId,
      email: req.body.email.toLowerCase(),
    }).lean();
    if (existing) {
      return next(
        new AppError('An employee with this email already exists in this tenant.', 409, 'DUPLICATE_EMPLOYEE')
      );
    }

    const created = await Employee.create({
      fullName: req.body.fullName,
      email: req.body.email.toLowerCase(),
      department: req.body.department || 'General',
      designation: req.body.designation || '',
      status: req.body.status || 'active',
      tenantId: req.tenantId,
    });

    res.status(201).json({
      success: true,
      message: 'Employee added successfully.',
      data: {
        id: String(created._id),
        fullName: created.fullName,
        email: created.email,
        department: created.department,
        designation: created.designation,
        status: created.status,
        tenantId: created.tenantId,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateEmployee = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const updates = {};
    const fields = ['fullName', 'department', 'designation', 'status'];
    for (const field of fields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const updated = await Employee.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return next(new AppError('Employee not found in this tenant workspace.', 404, 'EMPLOYEE_NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      message: 'Employee updated successfully.',
      data: {
        id: String(updated._id),
        fullName: updated.fullName,
        email: updated.email,
        department: updated.department,
        designation: updated.designation,
        status: updated.status,
        tenantId: updated.tenantId,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const deleteEmployee = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const deleted = await Employee.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).lean();

    if (!deleted) {
      return next(new AppError('Employee not found in this tenant workspace.', 404, 'EMPLOYEE_NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      message: 'Employee removed successfully.',
      data: { deleted: true, id: String(deleted._id) },
    });
  } catch (err) {
    next(err);
  }
};

// ==================== DOCUMENTS (Isolated per-tenant collection) ====================

const listDocuments = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const filter = { tenantId: req.tenantId };

    if (req.query.search && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ title: rx }, { category: rx }, { contentSummary: rx }];
    }
    if (req.query.category && req.query.category.trim()) {
      filter.category = new RegExp(`^${escapeRegex(req.query.category.trim())}$`, 'i');
    }

    const docs = await Document.find(filter)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      data: docs.map((doc) => ({
        id: String(doc._id),
        title: doc.title,
        category: doc.category,
        contentSummary: doc.contentSummary,
        uploadedBy: doc.uploadedBy
          ? { id: String(doc.uploadedBy._id), name: doc.uploadedBy.name, email: doc.uploadedBy.email }
          : null,
        tenantId: doc.tenantId,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
};

const createDocument = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const created = await Document.create({
      title: req.body.title,
      category: req.body.category || 'general',
      contentSummary: req.body.contentSummary || '',
      uploadedBy: req.userId,
      tenantId: req.tenantId,
    });

    res.status(201).json({
      success: true,
      message: 'Document created successfully.',
      data: {
        id: String(created._id),
        title: created.title,
        category: created.category,
        contentSummary: created.contentSummary,
        uploadedBy: req.userId,
        tenantId: created.tenantId,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateDocument = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const updates = {};
    const fields = ['title', 'category', 'contentSummary'];
    for (const field of fields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const updated = await Document.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return next(new AppError('Document not found in this tenant workspace.', 404, 'DOCUMENT_NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      message: 'Document updated successfully.',
      data: {
        id: String(updated._id),
        title: updated.title,
        category: updated.category,
        contentSummary: updated.contentSummary,
        tenantId: updated.tenantId,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const deleteDocument = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const deleted = await Document.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).lean();

    if (!deleted) {
      return next(new AppError('Document not found in this tenant workspace.', 404, 'DOCUMENT_NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      message: 'Document deleted successfully.',
      data: { deleted: true, id: String(deleted._id) },
    });
  } catch (err) {
    next(err);
  }
};

const escapeCsvCell = (value) => {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const getEmployeeStats = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const baseFilter = { tenantId: req.tenantId };
    const [total, active, inactive, byDepartment] = await Promise.all([
      Employee.countDocuments(baseFilter),
      Employee.countDocuments({ ...baseFilter, status: 'active' }),
      Employee.countDocuments({ ...baseFilter, status: 'inactive' }),
      Employee.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        total,
        active,
        inactive,
        departments: byDepartment.map((d) => ({
          department: d._id || 'General',
          count: d.count,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

const exportEmployeesCsv = async (req, res, next) => {
  try {
    const { Employee } = req.models;
    const filter = { tenantId: req.tenantId };
    if (req.query.department && req.query.department.trim()) {
      filter.department = new RegExp(`^${escapeRegex(req.query.department.trim())}$`, 'i');
    }
    if (req.query.status && ['active', 'inactive'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const employees = await Employee.find(filter).sort({ createdAt: -1 }).lean();
    const header = ['Full Name', 'Email', 'Department', 'Designation', 'Status', 'Created At'];
    const rows = [
      header.map(escapeCsvCell).join(','),
      ...employees.map((emp) =>
        [
          emp.fullName,
          emp.email,
          emp.department,
          emp.designation,
          emp.status,
          emp.createdAt ? new Date(emp.createdAt).toISOString() : '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const safeSlug = String(req.tenant?.subdomain || 'tenant').replace(/[^a-z0-9-_]/gi, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="employees-${safeSlug}.csv"`);
    res.status(200).send(`\uFEFF${rows.join('\r\n')}`);
  } catch (err) {
    next(err);
  }
};

const getDocumentStats = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const baseFilter = { tenantId: req.tenantId };
    const [total, byCategory] = await Promise.all([
      Document.countDocuments(baseFilter),
      Document.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        total,
        categories: byCategory.map((c) => ({
          category: c._id || 'general',
          count: c.count,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

const exportDocumentsCsv = async (req, res, next) => {
  try {
    const { Document } = req.models;
    const filter = { tenantId: req.tenantId };
    if (req.query.category && req.query.category.trim()) {
      filter.category = new RegExp(`^${escapeRegex(req.query.category.trim())}$`, 'i');
    }

    const docs = await Document.find(filter)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const header = ['Title', 'Category', 'Summary', 'Uploaded By', 'Uploader Email', 'Created At'];
    const rows = [
      header.map(escapeCsvCell).join(','),
      ...docs.map((doc) =>
        [
          doc.title,
          doc.category || 'general',
          doc.contentSummary || '',
          doc.uploadedBy?.name || '',
          doc.uploadedBy?.email || '',
          doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const safeSlug = String(req.tenant?.subdomain || 'tenant').replace(/[^a-z0-9-_]/gi, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="documents-${safeSlug}.csv"`);
    res.status(200).send(`\uFEFF${rows.join('\r\n')}`);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listEmployees,
  getEmployeeStats,
  exportEmployeesCsv,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  listDocuments,
  getDocumentStats,
  exportDocumentsCsv,
  createDocument,
  updateDocument,
  deleteDocument,
};
