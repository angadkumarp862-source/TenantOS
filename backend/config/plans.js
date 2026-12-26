const PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'Essential multi-tenant workspace for small teams.',
    monthlyPriceUsd: 29,
    currency: 'usd',
    monthlyApiLimit: 10000,
    maxUsers: 10,
    overageUnitRequests: 1000,
    overagePriceUsdPerUnit: 2.0,
    features: [
      'Isolated tenant MongoDB database',
      '10,000 API requests / month included',
      'Up to 10 team members',
      'Standard RBAC roles',
      'Dynamic company branding',
    ],
    stripeBasePriceId: process.env.STRIPE_PRICE_STARTER_BASE || null,
    stripeMeteredPriceId: process.env.STRIPE_PRICE_STARTER_METERED || null,
    recommended: false,
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    tagline: 'Built for growing B2B SaaS organizations.',
    monthlyPriceUsd: 99,
    currency: 'usd',
    monthlyApiLimit: 50000,
    maxUsers: 50,
    overageUnitRequests: 1000,
    overagePriceUsdPerUnit: 1.5,
    features: [
      'Isolated tenant MongoDB database',
      '50,000 API requests / month included',
      'Up to 50 team members',
      'Custom roles & granular permission matrix',
      'Full white-label theming & analytics',
      'Metered overage billing',
    ],
    stripeBasePriceId: process.env.STRIPE_PRICE_PRO_BASE || null,
    stripeMeteredPriceId: process.env.STRIPE_PRICE_PRO_METERED || null,
    recommended: true,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'High-volume API limits and advanced governance.',
    monthlyPriceUsd: 299,
    currency: 'usd',
    monthlyApiLimit: 200000,
    maxUsers: 500,
    overageUnitRequests: 1000,
    overagePriceUsdPerUnit: 1.0,
    features: [
      'Dedicated pooled MongoDB isolation',
      '200,000 API requests / month included',
      'Up to 500 team members',
      'Platform-level governance & audit controls',
      'Priority support & custom SLA',
      'Volume metered billing rates',
    ],
    stripeBasePriceId: process.env.STRIPE_PRICE_ENTERPRISE_BASE || null,
    stripeMeteredPriceId: process.env.STRIPE_PRICE_ENTERPRISE_METERED || null,
    recommended: false,
  },
};

const getAllPlans = () =>
  Object.values(PLANS).map((plan) => ({
    ...plan,
    stripeConfigured: Boolean(plan.stripeBasePriceId),
  }));

const getPlanById = (planId) => {
  if (!planId) return PLANS.starter;
  return PLANS[String(planId).toLowerCase()] || null;
};

const calculateEstimatedBill = (plan, trackedRequests) => {
  const safePlan = plan || PLANS.starter;
  const overageRequests = Math.max(0, trackedRequests - safePlan.monthlyApiLimit);
  const billableOverageUnits = Math.ceil(overageRequests / safePlan.overageUnitRequests);
  const overageAmountUsd = Number(
    (billableOverageUnits * safePlan.overagePriceUsdPerUnit).toFixed(2)
  );
  const totalEstimatedUsd = Number((safePlan.monthlyPriceUsd + overageAmountUsd).toFixed(2));

  return {
    basePriceUsd: safePlan.monthlyPriceUsd,
    planLimit: safePlan.monthlyApiLimit,
    trackedRequests,
    overageRequests,
    overageUnitSize: safePlan.overageUnitRequests,
    overageRatePerUnitUsd: safePlan.overagePriceUsdPerUnit,
    billableOverageUnits,
    overageAmountUsd,
    totalEstimatedUsd,
    usagePercentage: Number(
      Math.min(999, (trackedRequests / safePlan.monthlyApiLimit) * 100).toFixed(2)
    ),
  };
};

module.exports = {
  PLANS,
  getAllPlans,
  getPlanById,
  calculateEstimatedBill,
};
