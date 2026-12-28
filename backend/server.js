const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const { connectMasterDB, closeMasterDB } = require('./config/masterDB');
const { closeAllTenantConnections } = require('./config/tenantDB');
const { sanitizeObject } = require('./utils/sanitize');
const errorHandler = require('./middleware/errorHandler');

const tenantRoutes = require('./routes/tenantRoutes');
const authRoutes = require('./routes/authRoutes');
const rbacRoutes = require('./routes/rbacRoutes');
const userRoutes = require('./routes/userRoutes');
const usageRoutes = require('./routes/usageRoutes');
const billingRoutes = require('./routes/billingRoutes');
const { employeeRouter, documentRouter } = require('./routes/resourceRoutes');
const billingController = require('./controllers/billingController');

const app = express();

// Trust reverse proxy headers when deployed behind Nginx / load balancers
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// HTTP request logging
if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

// CORS configuration supporting wildcard tenant subdomains
const isOriginAllowed = (origin) => {
  if (!origin) return true; // Non-browser clients (Postman, curl, Stripe webhooks)
  if (env.ALLOWED_ORIGINS.includes(origin)) return true;

  try {
    const { hostname, protocol } = new URL(origin);
    if (!['http:', 'https:'].includes(protocol)) return false;
    const normalizedHost = hostname.toLowerCase();
    return env.ALLOWED_BASE_DOMAINS.some(
      (base) => normalizedHost === base || normalizedHost.endsWith(`.${base}`)
    );
  } catch {
    return false;
  }
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error(`CORS policy blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Subdomain', 'Stripe-Signature'],
  })
);

// IMPORTANT: Stripe webhook MUST receive raw body BEFORE express.json()
app.post(
  '/api/billing/webhook',
  express.raw({ type: 'application/json' }),
  billingController.handleWebhook
);

// Body parsers & cookies
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// NoSQL injection sanitization for body, query, and params
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  next();
});

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  skip: () => env.isTest,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests from this IP. Please try again later.' },
  },
});
app.use('/api', apiLimiter);

// Root system health endpoint (tenant-independent)
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'TenantOS API',
    status: 'healthy',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Mount modular REST API routes
app.use('/api/tenant', tenantRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/users', userRoutes);
app.use('/api/employees', employeeRouter);
app.use('/api/documents', documentRouter);
app.use('/api/usage', usageRoutes);
app.use('/api/billing', billingRoutes);

// 404 fallback for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
});

// Centralized error handler
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectMasterDB();
  } catch (err) {
    console.error(`[Startup] ${err.message}`);
    console.error('[Startup] Configure a valid MONGO_URI in backend/.env (MongoDB Atlas or local MongoDB).');
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`TenantOS Backend running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}`);
  });

  const gracefulShutdown = async (signal) => {
    console.log(`\n[Shutdown] Received ${signal}. Closing connections...`);
    server.close(async () => {
      await closeAllTenantConnections();
      await closeMasterDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  return server;
};

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
