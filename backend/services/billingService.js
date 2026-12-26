const env = require('../config/env');
const { getStripeClient, isStripeConfigured, isWebhookConfigured } = require('../config/stripe');
const { getAllPlans, getPlanById } = require('../config/plans');
const { getMasterConnection } = require('../config/masterDB');
const { getMasterModels } = require('../models/masterModels');
const usageService = require('./usageService');
const AppError = require('../utils/AppError');

const formatTenantUrl = (template, subdomain) =>
  String(template).replace('{subdomain}', subdomain);

const requireStripe = () => {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new AppError(
      'Stripe is not configured yet. Add STRIPE_SECRET_KEY (sk_test_...) in backend/.env to enable live Stripe Billing.',
      503,
      'STRIPE_NOT_CONFIGURED'
    );
  }
  return stripe;
};

const getBillingOverview = async ({ tenant, models }) => {
  const masterConn = getMasterConnection();
  const { InvoiceRecord, UsageSyncRecord } = getMasterModels(masterConn);

  const [usageSummary, invoices, syncHistory] = await Promise.all([
    usageService.getUsageSummary({ models, tenant }),
    InvoiceRecord.find({ tenantId: tenant._id }).sort({ createdAt: -1 }).limit(20).lean(),
    UsageSyncRecord.find({ tenantId: tenant._id }).sort({ syncedAt: -1 }).limit(10).lean(),
  ]);

  const currentPlan = getPlanById(tenant.subscription?.planId || 'starter');

  return {
    stripeConfigured: isStripeConfigured(),
    webhookConfigured: isWebhookConfigured(),
    subscription: {
      ...(tenant.subscription || {}),
      planName: currentPlan.name,
      monthlyPriceUsd: currentPlan.monthlyPriceUsd,
      monthlyApiLimit: currentPlan.monthlyApiLimit,
    },
    usageSummary,
    plans: getAllPlans(),
    invoices,
    syncHistory,
  };
};

const ensureStripeCustomer = async ({ tenant, user }) => {
  const stripe = requireStripe();
  const masterConn = getMasterConnection();
  const { Tenant } = getMasterModels(masterConn);

  if (tenant.subscription?.stripeCustomerId) {
    return tenant.subscription.stripeCustomerId;
  }

  const customer = await stripe.customers.create({
    name: tenant.companyName,
    email: tenant.settings?.supportEmail || user?.email || undefined,
    metadata: {
      tenantId: String(tenant._id),
      subdomain: tenant.subdomain,
    },
  });

  await Tenant.updateOne(
    { _id: tenant._id },
    { $set: { 'subscription.stripeCustomerId': customer.id } }
  );

  tenant.subscription = { ...(tenant.subscription || {}), stripeCustomerId: customer.id };
  return customer.id;
};

const createCheckoutSession = async ({ tenant, user, planId }) => {
  const stripe = requireStripe();
  const plan = getPlanById(planId);
  if (!plan) {
    throw new AppError(`Unknown subscription plan: ${planId}`, 400, 'INVALID_PLAN');
  }
  if (!plan.stripeBasePriceId) {
    throw new AppError(
      `Stripe price ID is not configured for plan "${plan.name}". Set STRIPE_PRICE_${plan.id.toUpperCase()}_BASE in backend/.env.`,
      503,
      'STRIPE_PRICE_NOT_CONFIGURED'
    );
  }

  const customerId = await ensureStripeCustomer({ tenant, user });

  const lineItems = [{ price: plan.stripeBasePriceId, quantity: 1 }];
  if (plan.stripeMeteredPriceId) {
    lineItems.push({ price: plan.stripeMeteredPriceId });
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: lineItems,
    success_url: formatTenantUrl(env.STRIPE_SUCCESS_URL, tenant.subdomain),
    cancel_url: formatTenantUrl(env.STRIPE_CANCEL_URL, tenant.subdomain),
    metadata: {
      tenantId: String(tenant._id),
      subdomain: tenant.subdomain,
      planId: plan.id,
    },
    subscription_data: {
      metadata: {
        tenantId: String(tenant._id),
        subdomain: tenant.subdomain,
        planId: plan.id,
      },
    },
  });

  return { sessionId: session.id, url: session.url };
};

const createCustomerPortalSession = async ({ tenant, user }) => {
  const stripe = requireStripe();
  const customerId = await ensureStripeCustomer({ tenant, user });

  const portalSession = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: formatTenantUrl(env.STRIPE_PORTAL_RETURN_URL, tenant.subdomain),
  });

  return { url: portalSession.url };
};

const cancelSubscription = async ({ tenant }) => {
  const stripe = requireStripe();
  const subId = tenant.subscription?.stripeSubscriptionId;
  if (!subId) {
    throw new AppError('No active Stripe subscription found for this tenant.', 400, 'NO_SUBSCRIPTION');
  }

  const updated = await stripe.subscriptions.update(subId, {
    cancel_at_period_end: true,
  });

  const masterConn = getMasterConnection();
  const { Tenant } = getMasterModels(masterConn);
  await Tenant.updateOne(
    { _id: tenant._id },
    {
      $set: {
        'subscription.cancelAtPeriodEnd': true,
        'subscription.status': updated.status,
      },
    }
  );

  return {
    subscriptionId: updated.id,
    status: updated.status,
    cancelAtPeriodEnd: updated.cancel_at_period_end,
    currentPeriodEnd: updated.current_period_end
      ? new Date(updated.current_period_end * 1000)
      : null,
  };
};

/**
 * Sync metered API overage usage to Stripe safely with idempotency.
 * Prevents duplicate billing for the same period & overage quantity.
 */
const syncMeteredUsage = async ({ tenant, models }) => {
  const masterConn = getMasterConnection();
  const { UsageSyncRecord } = getMasterModels(masterConn);

  const summary = await usageService.getUsageSummary({ models, tenant });
  const billingPeriod = summary.billingPeriod;
  const billableOverageUnits = summary.usage.billableOverageUnits;
  const idempotencyKey = `${String(tenant._id)}:${billingPeriod}:units:${billableOverageUnits}`;

  const existing = await UsageSyncRecord.findOne({ idempotencyKey }).lean();
  if (existing) {
    return {
      duplicate: true,
      message: 'This usage snapshot has already been synced/recorded (idempotent skip).',
      record: existing,
    };
  }

  if (billableOverageUnits <= 0) {
    const record = await UsageSyncRecord.create({
      tenantId: tenant._id,
      idempotencyKey,
      billingPeriod,
      trackedRequests: summary.usage.trackedRequests,
      billableOverageUnits: 0,
      status: 'skipped',
      notes: 'Usage is within included plan limit. No billable overage to sync.',
    });
    return { duplicate: false, record };
  }

  if (!isStripeConfigured() || !tenant.subscription?.stripeSubscriptionItemId) {
    throw new AppError(
      'Stripe metered subscription item is not configured for this tenant. Configure STRIPE_SECRET_KEY and attach a metered subscription before syncing billable usage.',
      503,
      'STRIPE_METERED_NOT_CONFIGURED'
    );
  }

  const stripe = getStripeClient();
  const usageRecord = await stripe.subscriptionItems.createUsageRecord(
    tenant.subscription.stripeSubscriptionItemId,
    {
      quantity: billableOverageUnits,
      timestamp: Math.floor(Date.now() / 1000),
      action: 'set',
    },
    { idempotencyKey }
  );

  const record = await UsageSyncRecord.create({
    tenantId: tenant._id,
    idempotencyKey,
    billingPeriod,
    trackedRequests: summary.usage.trackedRequests,
    billableOverageUnits,
    stripeUsageRecordId: usageRecord.id,
    status: 'synced',
    notes: 'Successfully reported overage units to Stripe Metered Billing.',
  });

  return { duplicate: false, record };
};

/**
 * Verify Stripe webhook signature & process event idempotently.
 */
const processStripeWebhook = async ({ rawBody, signature }) => {
  if (!isWebhookConfigured()) {
    throw new AppError(
      'STRIPE_WEBHOOK_SECRET is not configured on the server.',
      503,
      'STRIPE_WEBHOOK_NOT_CONFIGURED'
    );
  }
  if (!signature) {
    throw new AppError('Missing Stripe-Signature header.', 400, 'MISSING_STRIPE_SIGNATURE');
  }

  // Use Stripe SDK signature verification (constructEvent works even without live network key)
  const stripe = getStripeClient() || require('stripe')('sk_webhook_verify_only');
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    throw new AppError(
      `Stripe webhook signature verification failed: ${err.message}`,
      400,
      'INVALID_STRIPE_SIGNATURE'
    );
  }

  const masterConn = getMasterConnection();
  const { Tenant, StripeEvent, InvoiceRecord } = getMasterModels(masterConn);

  // Idempotency check
  const existingEvent = await StripeEvent.findOne({ eventId: event.id }).lean();
  if (existingEvent) {
    return { received: true, duplicate: true, eventId: event.id, type: event.type };
  }

  let tenantId = null;
  const dataObject = event.data?.object || {};

  try {
    const metadataTenantId = dataObject.metadata?.tenantId || null;
    const customerId = dataObject.customer || null;

    const findTenant = async () => {
      if (metadataTenantId) {
        const byId = await Tenant.findById(metadataTenantId);
        if (byId) return byId;
      }
      if (customerId) {
        return Tenant.findOne({ 'subscription.stripeCustomerId': customerId });
      }
      return null;
    };

    switch (event.type) {
      case 'checkout.session.completed': {
        const tenant = await findTenant();
        if (tenant) {
          tenantId = tenant._id;
          const planId = dataObject.metadata?.planId || tenant.subscription?.planId || 'starter';
          await Tenant.updateOne(
            { _id: tenant._id },
            {
              $set: {
                'subscription.planId': planId,
                'subscription.status': 'active',
                'subscription.stripeCustomerId': customerId || tenant.subscription?.stripeCustomerId,
                'subscription.stripeSubscriptionId':
                  dataObject.subscription || tenant.subscription?.stripeSubscriptionId,
                'subscription.cancelAtPeriodEnd': false,
              },
            }
          );
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const tenant = await findTenant();
        if (tenant) {
          tenantId = tenant._id;
          const meteredItem = (dataObject.items?.data || []).find(
            (item) => item.price?.recurring?.usage_type === 'metered'
          );
          await Tenant.updateOne(
            { _id: tenant._id },
            {
              $set: {
                'subscription.status':
                  event.type === 'customer.subscription.deleted'
                    ? 'canceled'
                    : dataObject.status || tenant.subscription?.status,
                'subscription.stripeSubscriptionId': dataObject.id,
                'subscription.stripeSubscriptionItemId':
                  meteredItem?.id || tenant.subscription?.stripeSubscriptionItemId || null,
                'subscription.cancelAtPeriodEnd': Boolean(dataObject.cancel_at_period_end),
                'subscription.currentPeriodStart': dataObject.current_period_start
                  ? new Date(dataObject.current_period_start * 1000)
                  : null,
                'subscription.currentPeriodEnd': dataObject.current_period_end
                  ? new Date(dataObject.current_period_end * 1000)
                  : null,
              },
            }
          );
        }
        break;
      }
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const tenant = await findTenant();
        if (tenant) {
          tenantId = tenant._id;
          const isPaid = event.type === 'invoice.paid';
          await InvoiceRecord.updateOne(
            { stripeInvoiceId: dataObject.id },
            {
              $set: {
                tenantId: tenant._id,
                stripeInvoiceId: dataObject.id,
                stripeCustomerId: customerId,
                invoiceNumber: dataObject.number || null,
                amountDue: (dataObject.amount_due || 0) / 100,
                amountPaid: (dataObject.amount_paid || 0) / 100,
                currency: dataObject.currency || 'usd',
                status: isPaid ? 'paid' : 'payment_failed',
                hostedInvoiceUrl: dataObject.hosted_invoice_url || null,
                invoicePdf: dataObject.invoice_pdf || null,
                periodStart: dataObject.period_start
                  ? new Date(dataObject.period_start * 1000)
                  : null,
                periodEnd: dataObject.period_end ? new Date(dataObject.period_end * 1000) : null,
                paidAt: isPaid ? new Date() : null,
              },
            },
            { upsert: true }
          );

          await Tenant.updateOne(
            { _id: tenant._id },
            {
              $set: {
                'subscription.lastPaymentStatus': isPaid ? 'succeeded' : 'failed',
                'subscription.lastInvoiceId': dataObject.id,
                ...(isPaid ? {} : { 'subscription.status': 'past_due' }),
              },
            }
          );
        }
        break;
      }
      default:
        break;
    }

    await StripeEvent.create({
      eventId: event.id,
      type: event.type,
      status: 'processed',
      tenantId,
      processedAt: new Date(),
    });

    return { received: true, duplicate: false, eventId: event.id, type: event.type };
  } catch (err) {
    await StripeEvent.create({
      eventId: event.id,
      type: event.type,
      status: 'failed',
      tenantId,
      error: err.message,
    }).catch(() => {});
    throw err;
  }
};

module.exports = {
  getBillingOverview,
  ensureStripeCustomer,
  createCheckoutSession,
  createCustomerPortalSession,
  cancelSubscription,
  syncMeteredUsage,
  processStripeWebhook,
};
