process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'unit_test_access_secret_32_characters_long_123';
process.env.JWT_REFRESH_SECRET = 'unit_test_refresh_secret_32_characters_long_456';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_unit_test_webhook_secret_123456';
process.env.STRIPE_SECRET_KEY = '';

const request = require('supertest');
const jwt = require('jsonwebtoken');

const { app } = require('../server');
const { sanitizeObject, isValidSubdomain, isValidTenantDatabaseName } = require('../utils/sanitize');
const { extractSubdomainFromRequest } = require('../utils/subdomain');
const {
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/tokens');
const { calculateEstimatedBill, getPlanById } = require('../config/plans');
const { authorize } = require('../middleware/authorize');
const authenticate = require('../middleware/authenticate');
const { getTenantConnection } = require('../config/tenantDB');

describe('HTTP Routes, Security Headers & Stripe Webhook Verification', () => {
  test('GET /api/health returns 200 with Helmet security headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.service).toBe('TenantOS API');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('GET /api/billing/plans returns Starter, Professional, and Enterprise plans', async () => {
    const res = await request(app).get('/api/billing/plans');
    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.id)).toEqual(['starter', 'professional', 'enterprise']);
    expect(res.body.data[1].monthlyApiLimit).toBe(50000);
    expect(res.body.data[2].monthlyApiLimit).toBe(200000);
  });

  test('GET /api/tenant/me rejects missing subdomain on base host', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'tenantos.com');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('TENANT_SUBDOMAIN_REQUIRED');
  });

  test('GET /api/tenant/me rejects reserved subdomain www', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'www.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SUBDOMAIN');
  });

  test('GET /api/tenant/me rejects nested subdomain', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'a.b.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SUBDOMAIN');
  });

  test('POST /api/billing/webhook rejects missing Stripe-Signature header', async () => {
    const res = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ id: 'evt_1', type: 'invoice.paid' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_STRIPE_SIGNATURE');
  });

  test('POST /api/billing/webhook rejects tampered Stripe-Signature header', async () => {
    const res = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=123,v1=invalid_hmac')
      .send(JSON.stringify({ id: 'evt_2', type: 'invoice.paid' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_STRIPE_SIGNATURE');
  });

  test('returns 404 ROUTE_NOT_FOUND for unknown API paths', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});

describe('Security Utilities: Subdomain, Sanitization, DB Validation & Tokens', () => {
  test('extracts subdomain from wildcard host and prevents header spoofing', () => {
    const realHost = extractSubdomainFromRequest({
      headers: { host: 'abc.127.0.0.1.nip.io:5000', 'x-tenant-subdomain': 'xyz' },
    });
    expect(realHost.subdomain).toBe('abc');
    expect(realHost.source).toBe('hostname');

    const devLocal = extractSubdomainFromRequest({
      headers: { host: 'localhost:5000', 'x-tenant-subdomain': 'xyz' },
    });
    expect(devLocal.subdomain).toBe('xyz');
    expect(devLocal.source).toBe('header');
  });

  test('sanitizes MongoDB NoSQL injection operators recursively', () => {
    const dirty = {
      email: 'a@b.com',
      $where: 'malicious()',
      nested: { $ne: null, 'user.role': 'admin', safe: 'ok' },
    };
    const clean = sanitizeObject(dirty);
    expect(clean).toEqual({ email: 'a@b.com', nested: { safe: 'ok' } });
  });

  test('validates subdomains and tenant database names strictly', () => {
    expect(isValidSubdomain('abc')).toBe(true);
    expect(isValidSubdomain('company-1')).toBe(true);
    expect(isValidSubdomain('www')).toBe(false);
    expect(isValidSubdomain('../etc')).toBe(false);

    expect(isValidTenantDatabaseName('tenant_abc')).toBe(true);
    expect(isValidTenantDatabaseName('admin')).toBe(false);
    expect(isValidTenantDatabaseName('tenantos_master')).toBe(false);
    expect(isValidTenantDatabaseName('../master')).toBe(false);
  });

  test('rejects arbitrary database names in dynamic connection manager', async () => {
    await expect(getTenantConnection('admin')).rejects.toThrow('Invalid tenant database identifier');
    await expect(getTenantConnection('local')).rejects.toThrow('Invalid tenant database identifier');
  });

  test('signs, verifies, and hashes JWT access/refresh tokens', () => {
    const access = signAccessToken({
      userId: 'u1',
      tenantId: 't1',
      subdomain: 'abc',
      roleId: 'r1',
      roleName: 'Tenant Admin',
      email: 'admin@abc.tenantos.local',
    });
    const decoded = verifyAccessToken(access);
    expect(decoded.tokenType).toBe('access');
    expect(decoded.tenantId).toBe('t1');

    const refresh = signRefreshToken({ userId: 'u1', tenantId: 't1', subdomain: 'abc', jti: 'j1' });
    expect(verifyRefreshToken(refresh).tokenType).toBe('refresh');
    expect(hashToken(refresh)).not.toBe(refresh);
    expect(hashToken(refresh)).toHaveLength(64);
  });
});

describe('RBAC Middleware & Metered Billing Calculations', () => {
  test('authorize middleware enforces 401 and 403 accurately', () => {
    const nextUnauth = jest.fn();
    authorize('users:delete')({}, {}, nextUnauth);
    expect(nextUnauth.mock.calls[0][0].statusCode).toBe(401);

    const nextForbidden = jest.fn();
    authorize('users:delete')(
      { user: { _id: '1' }, tenant: { _id: 't1' }, permissions: new Set(['users:read']) },
      {},
      nextForbidden
    );
    expect(nextForbidden.mock.calls[0][0].statusCode).toBe(403);

    const nextAllowed = jest.fn();
    authorize('users:delete')(
      { user: { _id: '1' }, tenant: { _id: 't1' }, permissions: new Set(['users:delete']) },
      {},
      nextAllowed
    );
    expect(nextAllowed).toHaveBeenCalledWith();
  });

  test('authenticate middleware rejects cross-tenant JWT token with 403', async () => {
    const token = signAccessToken({
      userId: 'u1',
      tenantId: 'tenant-abc-id',
      subdomain: 'abc',
      roleId: 'r1',
      roleName: 'Tenant Admin',
      email: 'admin@abc.tenantos.local',
    });
    const next = jest.fn();
    await authenticate(
      {
        headers: { authorization: `Bearer ${token}` },
        tenant: { _id: 'tenant-xyz-id', subdomain: 'xyz' },
        models: {},
      },
      {},
      next
    );
    expect(next.mock.calls[0][0].statusCode).toBe(403);
    expect(next.mock.calls[0][0].code).toBe('CROSS_TENANT_FORBIDDEN');
  });

  test('authenticate middleware rejects expired JWT token', async () => {
    const expired = jwt.sign(
      { sub: 'u1', tenantId: 't1', subdomain: 'abc', tokenType: 'access' },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: -5 }
    );
    const next = jest.fn();
    await authenticate(
      {
        headers: { authorization: `Bearer ${expired}` },
        tenant: { _id: 't1', subdomain: 'abc' },
        models: {},
      },
      {},
      next
    );
    expect(next.mock.calls[0][0].name).toBe('TokenExpiredError');
  });

  test('calculates metered overage billing accurately', () => {
    const pro = getPlanById('professional');
    const under = calculateEstimatedBill(pro, 25000);
    expect(under.overageRequests).toBe(0);
    expect(under.billableOverageUnits).toBe(0);
    expect(under.totalEstimatedUsd).toBe(99);
    expect(under.usagePercentage).toBe(50);

    const over = calculateEstimatedBill(pro, 52500);
    expect(over.overageRequests).toBe(2500);
    expect(over.billableOverageUnits).toBe(3); // ceil(2500 / 1000)
    expect(over.overageAmountUsd).toBe(4.5);
    expect(over.totalEstimatedUsd).toBe(103.5);
  });
});
