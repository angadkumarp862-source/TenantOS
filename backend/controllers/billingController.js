const { getAllPlans } = require('../config/plans');
const billingService = require('../services/billingService');

const getPlans = (req, res) => {
  res.status(200).json({
    success: true,
    data: getAllPlans(),
  });
};

const getOverview = async (req, res, next) => {
  try {
    const overview = await billingService.getBillingOverview({
      tenant: req.tenant,
      models: req.models,
    });
    res.status(200).json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
};

const createCheckout = async (req, res, next) => {
  try {
    const session = await billingService.createCheckoutSession({
      tenant: req.tenant,
      user: req.user,
      planId: req.body.planId,
    });
    res.status(200).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
};

const createPortal = async (req, res, next) => {
  try {
    const session = await billingService.createCustomerPortalSession({
      tenant: req.tenant,
      user: req.user,
    });
    res.status(200).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
};

const cancelSubscription = async (req, res, next) => {
  try {
    const result = await billingService.cancelSubscription({
      tenant: req.tenant,
    });
    res.status(200).json({
      success: true,
      message: 'Subscription scheduled to cancel at period end.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const syncUsage = async (req, res, next) => {
  try {
    const result = await billingService.syncMeteredUsage({
      tenant: req.tenant,
      models: req.models,
    });
    res.status(200).json({
      success: true,
      message: result.duplicate
        ? 'Usage snapshot already synced (idempotent).'
        : 'Metered usage sync processed.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];
    const result = await billingService.processStripeWebhook({
      rawBody: req.body,
      signature,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPlans,
  getOverview,
  createCheckout,
  createPortal,
  cancelSubscription,
  syncUsage,
  handleWebhook,
};
