const { getPlanById, calculateEstimatedBill } = require('../config/plans');

const getCurrentBillingPeriod = (date = new Date()) => date.toISOString().slice(0, 7); // YYYY-MM
const getUsageDate = (date = new Date()) => date.toISOString().slice(0, 10); // YYYY-MM-DD

const recordApiRequest = async ({
  UsageLog,
  tenantId,
  endpoint,
  method,
  statusCode,
  userId = null,
  billable = true,
  timestamp = new Date(),
}) => {
  await UsageLog.create({
    tenantId: String(tenantId),
    endpoint,
    method,
    statusCode,
    usageDate: getUsageDate(timestamp),
    billingPeriod: getCurrentBillingPeriod(timestamp),
    requestCount: 1,
    billable,
    userId,
  });
};

const getUsageSummary = async ({ models, tenant, billingPeriod = null }) => {
  const { UsageLog } = models;
  const period = billingPeriod || getCurrentBillingPeriod();
  const tenantId = String(tenant._id);
  const plan = getPlanById(tenant.subscription?.planId || 'starter');

  const [totalsAgg, dailyAgg, endpointAgg] = await Promise.all([
    UsageLog.aggregate([
      { $match: { tenantId, billingPeriod: period } },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: '$requestCount' },
          billableRequests: {
            $sum: { $cond: ['$billable', '$requestCount', 0] },
          },
          errorRequests: {
            $sum: { $cond: [{ $gte: ['$statusCode', 400] }, '$requestCount', 0] },
          },
        },
      },
    ]),
    UsageLog.aggregate([
      { $match: { tenantId, billingPeriod: period } },
      {
        $group: {
          _id: '$usageDate',
          requests: { $sum: '$requestCount' },
          billable: { $sum: { $cond: ['$billable', '$requestCount', 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    UsageLog.aggregate([
      { $match: { tenantId, billingPeriod: period } },
      {
        $group: {
          _id: { endpoint: '$endpoint', method: '$method' },
          requests: { $sum: '$requestCount' },
          billable: { $sum: { $cond: ['$billable', '$requestCount', 0] } },
        },
      },
      { $sort: { requests: -1 } },
      { $limit: 15 },
    ]),
  ]);

  const totals = totalsAgg[0] || {
    totalRequests: 0,
    billableRequests: 0,
    errorRequests: 0,
  };

  const estimate = calculateEstimatedBill(plan, totals.billableRequests);

  // Build 14-day chart series with zeros filled for missing dates
  const dailyMap = new Map(dailyAgg.map((d) => [d._id, d]));
  const dailySeries = [];
  const today = new Date();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = getUsageDate(d);
    const row = dailyMap.get(key);
    dailySeries.push({
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      requests: row ? row.requests : 0,
      billable: row ? row.billable : 0,
    });
  }

  return {
    billingPeriod: period,
    plan: {
      id: plan.id,
      name: plan.name,
      monthlyApiLimit: plan.monthlyApiLimit,
      monthlyPriceUsd: plan.monthlyPriceUsd,
    },
    usage: {
      trackedRequests: totals.totalRequests,
      billableRequests: totals.billableRequests,
      errorRequests: totals.errorRequests,
      planLimit: plan.monthlyApiLimit,
      usagePercentage: estimate.usagePercentage,
      remainingIncluded: Math.max(0, plan.monthlyApiLimit - totals.billableRequests),
      overageRequests: estimate.overageRequests,
      billableOverageUnits: estimate.billableOverageUnits,
    },
    billingEstimate: estimate,
    dailySeries,
    topEndpoints: endpointAgg.map((e) => ({
      endpoint: e._id.endpoint,
      method: e._id.method,
      requests: e.requests,
      billable: e.billable,
    })),
  };
};

module.exports = {
  getCurrentBillingPeriod,
  getUsageDate,
  recordApiRequest,
  getUsageSummary,
};
