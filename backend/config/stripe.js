const Stripe = require('stripe');
const env = require('./env');

let stripeInstance = null;

const isStripeConfigured = () => Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_SECRET_KEY.startsWith('sk_'));

const isWebhookConfigured = () =>
  Boolean(env.STRIPE_WEBHOOK_SECRET && env.STRIPE_WEBHOOK_SECRET.startsWith('whsec_'));

const getStripeClient = () => {
  if (!isStripeConfigured()) {
    return null;
  }
  if (!stripeInstance) {
    stripeInstance = new Stripe(env.STRIPE_SECRET_KEY, {
      appInfo: {
        name: 'TenantOS SaaS',
        version: '1.0.0',
      },
    });
  }
  return stripeInstance;
};

module.exports = {
  getStripeClient,
  isStripeConfigured,
  isWebhookConfigured,
};
