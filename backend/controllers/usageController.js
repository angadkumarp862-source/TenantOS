const usageService = require('../services/usageService');

const getUsageSummary = async (req, res, next) => {
  try {
    const summary = await usageService.getUsageSummary({
      models: req.models,
      tenant: req.tenant,
      billingPeriod: req.query.period || null,
    });
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
};

module.exports = { getUsageSummary };
