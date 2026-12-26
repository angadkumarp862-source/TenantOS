const { getMasterConnection } = require('../config/masterDB');
const { getMasterModels } = require('../models/masterModels');
const { getActiveTenantConnectionCount } = require('../config/tenantDB');
const { getPlanById } = require('../config/plans');
const usageService = require('../services/usageService');
const AppError = require('../utils/AppError');

const formatTenantPublic = (tenant) => ({
  id: String(tenant._id),
  companyName: tenant.companyName,
  subdomain: tenant.subdomain,
  status: tenant.status,
  branding: {
    companyName: tenant.branding?.companyName || tenant.companyName,
    logo: tenant.branding?.logo || '',
    primaryColor: tenant.branding?.primaryColor || '#2563EB',
    secondaryColor: tenant.branding?.secondaryColor || '#1E40AF',
    backgroundColor: tenant.branding?.backgroundColor || '#F8FAFC',
    textColor: tenant.branding?.textColor || '#0F172A',
  },
  settings: {
    allowSelfRegistration: tenant.settings?.allowSelfRegistration ?? true,
    defaultRoleName: tenant.settings?.defaultRoleName || 'Viewer',
    usageTrackingEnabled: tenant.settings?.usageTrackingEnabled ?? true,
    notifyOnLimitPercent: tenant.settings?.notifyOnLimitPercent ?? 80,
    supportEmail: tenant.settings?.supportEmail || '',
  },
  subscription: {
    planId: tenant.subscription?.planId || 'starter',
    status: tenant.subscription?.status || 'active',
    cancelAtPeriodEnd: Boolean(tenant.subscription?.cancelAtPeriodEnd),
    currentPeriodEnd: tenant.subscription?.currentPeriodEnd || null,
  },
  createdAt: tenant.createdAt,
  updatedAt: tenant.updatedAt,
});

const getTenantMe = (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      tenant: formatTenantPublic(req.tenant),
      resolutionSource: req.tenantResolutionSource,
    },
  });
};

const getTenantBranding = (req, res) => {
  const pub = formatTenantPublic(req.tenant);
  res.status(200).json({
    success: true,
    data: pub.branding,
  });
};

const getTenantHealth = async (req, res) => {
  const readyState = req.db?.readyState ?? 0;
  const collections = readyState === 1 ? await req.db.db.listCollections().toArray() : [];

  res.status(readyState === 1 ? 200 : 503).json({
    success: readyState === 1,
    data: {
      tenant: req.tenant.subdomain,
      companyName: req.tenant.companyName,
      databaseName: req.db?.name || req.tenant.databaseName,
      status: readyState === 1 ? 'connected' : 'disconnected',
      readyState,
      pooledTenantConnections: getActiveTenantConnectionCount(),
      collections: collections.map((c) => c.name).sort(),
      timestamp: new Date().toISOString(),
    },
  });
};

const getTenantSettings = (req, res) => {
  const pub = formatTenantPublic(req.tenant);
  res.status(200).json({
    success: true,
    data: {
      companyName: pub.companyName,
      subdomain: pub.subdomain,
      status: pub.status,
      branding: pub.branding,
      settings: pub.settings,
      subscription: pub.subscription,
    },
  });
};

const updateTenantBranding = async (req, res, next) => {
  try {
    const masterConn = getMasterConnection();
    const { Tenant } = getMasterModels(masterConn);

    const updates = {};
    const fields = ['companyName', 'logo', 'primaryColor', 'secondaryColor', 'backgroundColor', 'textColor'];
    for (const field of fields) {
      if (req.body[field] !== undefined) {
        updates[`branding.${field}`] = req.body[field];
      }
    }
    if (req.body.companyName) {
      updates.companyName = req.body.companyName;
    }

    const updated = await Tenant.findByIdAndUpdate(
      req.tenant._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    res.status(200).json({
      success: true,
      message: 'Tenant branding updated successfully.',
      data: formatTenantPublic(updated).branding,
    });
  } catch (err) {
    next(err);
  }
};

const updateTenantSettings = async (req, res, next) => {
  try {
    const masterConn = getMasterConnection();
    const { Tenant } = getMasterModels(masterConn);

    const updates = {};
    if (req.body.companyName !== undefined) {
      updates.companyName = req.body.companyName;
      updates['branding.companyName'] = req.body.companyName;
    }
    const settingFields = [
      'allowSelfRegistration',
      'defaultRoleName',
      'usageTrackingEnabled',
      'notifyOnLimitPercent',
      'supportEmail',
    ];
    for (const field of settingFields) {
      if (req.body[field] !== undefined) {
        updates[`settings.${field}`] = req.body[field];
      }
    }

    const updated = await Tenant.findByIdAndUpdate(
      req.tenant._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    res.status(200).json({
      success: true,
      message: 'Tenant settings updated successfully.',
      data: formatTenantPublic(updated),
    });
  } catch (err) {
    next(err);
  }
};

const getDashboardStats = async (req, res, next) => {
  try {
    const tenantId = String(req.tenant._id);
    const { User, Role, Employee, Document } = req.models;
    const [totalUsers, activeUsers, invitedUsers, totalRoles, totalEmployees, totalDocuments, usageSummary] =
      await Promise.all([
        User.countDocuments({ tenantId }),
        User.countDocuments({ tenantId, status: 'active' }),
        User.countDocuments({ tenantId, status: 'invited' }),
        Role.countDocuments({ tenantId }),
        Employee.countDocuments({ tenantId }),
        Document.countDocuments({ tenantId }),
        usageService.getUsageSummary({ models: req.models, tenant: req.tenant }),
      ]);

    const plan = getPlanById(req.tenant.subscription?.planId || 'starter');

    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalUsers,
          activeUsers,
          invitedUsers,
          assignedRoles: totalRoles,
          totalEmployees,
          totalDocuments,
          apiRequests: usageSummary.usage.trackedRequests,
          monthlyUsagePercent: usageSummary.usage.usagePercentage,
          currentSubscription: plan.name,
          subscriptionStatus: req.tenant.subscription?.status || 'active',
          monthlyApiLimit: plan.monthlyApiLimit,
          estimatedBillUsd: usageSummary.billingEstimate.totalEstimatedUsd,
        },
        usageSummary,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Super Admin platform-level tenant list
const listAllTenants = async (req, res, next) => {
  try {
    const masterConn = getMasterConnection();
    const { Tenant } = getMasterModels(masterConn);
    const tenants = await Tenant.find({}).sort({ createdAt: -1 }).lean();

    res.status(200).json({
      success: true,
      data: tenants.map((t) => ({
        ...formatTenantPublic(t),
        databaseName: t.databaseName,
      })),
    });
  } catch (err) {
    next(err);
  }
};

const updateTenantStatus = async (req, res, next) => {
  try {
    const masterConn = getMasterConnection();
    const { Tenant } = getMasterModels(masterConn);
    const updated = await Tenant.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return next(new AppError('Tenant not found.', 404, 'TENANT_NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      message: `Tenant status updated to ${updated.status}.`,
      data: formatTenantPublic(updated),
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getTenantMe,
  getTenantBranding,
  getTenantHealth,
  getTenantSettings,
  updateTenantBranding,
  updateTenantSettings,
  getDashboardStats,
  listAllTenants,
  updateTenantStatus,
};
