const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isTest = NODE_ENV === 'test';
const isProduction = NODE_ENV === 'production';

// Require explicit secrets in production. In dev/test, warn and fall back to ephemeral secrets.
const resolveSecret = (name) => {
  const value = process.env[name];
  if (value && value.trim().length >= 16 && !value.startsWith('replace_with_')) {
    return value.trim();
  }
  if (isProduction) {
    throw new Error(`Missing or weak required environment variable: ${name}`);
  }
  const ephemeral = crypto.randomBytes(48).toString('hex');
  if (!isTest) {
    console.warn(
      `[Config] Warning: ${name} is not set or too weak. Using an ephemeral runtime secret (tokens reset on restart).`
    );
  }
  return ephemeral;
};

const parseList = (value, fallback) =>
  (value || fallback)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

const env = {
  NODE_ENV,
  isTest,
  isProduction,
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017',
  MASTER_DB_NAME: process.env.MASTER_DB_NAME || 'tenantos_master',
  MONGO_MAX_POOL_SIZE: parseInt(process.env.MONGO_MAX_POOL_SIZE || '10', 10),
  MONGO_MIN_POOL_SIZE: parseInt(process.env.MONGO_MIN_POOL_SIZE || '1', 10),
  MONGO_SERVER_SELECTION_TIMEOUT_MS: parseInt(
    process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || '5000',
    10
  ),
  BASE_DOMAIN: (process.env.BASE_DOMAIN || '127.0.0.1.nip.io').toLowerCase(),
  ALLOWED_BASE_DOMAINS: parseList(
    process.env.ALLOWED_BASE_DOMAINS,
    'localhost,lvh.me,127.0.0.1.nip.io,tenantos.com'
  ),
  CLIENT_PORT: parseInt(process.env.CLIENT_PORT || '5173', 10),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  JWT_ACCESS_SECRET: resolveSecret('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: resolveSecret('JWT_REFRESH_SECRET'),
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  BCRYPT_ROUNDS: Math.min(Math.max(parseInt(process.env.BCRYPT_ROUNDS || '10', 10), 4), 14),
  PASSWORD_RESET_EXPIRES_MINUTES: parseInt(
    process.env.PASSWORD_RESET_EXPIRES_MINUTES || '30',
    10
  ),
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true' || isProduction,
  COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE || 'lax',
  STRIPE_SECRET_KEY: (process.env.STRIPE_SECRET_KEY || '').trim(),
  STRIPE_WEBHOOK_SECRET: (process.env.STRIPE_WEBHOOK_SECRET || '').trim(),
  STRIPE_SUCCESS_URL:
    process.env.STRIPE_SUCCESS_URL ||
    'http://{subdomain}.127.0.0.1.nip.io:5173/billing?checkout=success',
  STRIPE_CANCEL_URL:
    process.env.STRIPE_CANCEL_URL ||
    'http://{subdomain}.127.0.0.1.nip.io:5173/billing?checkout=cancelled',
  STRIPE_PORTAL_RETURN_URL:
    process.env.STRIPE_PORTAL_RETURN_URL || 'http://{subdomain}.127.0.0.1.nip.io:5173/billing',
};

module.exports = env;
