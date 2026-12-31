process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long_123';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_456';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_tenantos_webhook_secret_123456';
process.env.STRIPE_SECRET_KEY = '';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const Stripe = require('stripe');
const { MongoMemoryServer } = require('mongodb-memory-server');

const env = require('../config/env');
const { connectMasterDB, closeMasterDB, setMasterUriOverride } = require('../config/masterDB');
const {
  closeAllTenantConnections,
  getTenantConnection,
  getActiveTenantConnectionCount,
} = require('../config/tenantDB');
const { getMasterModels } = require('../models/masterModels');
const { seedTenantWorkspace, SAMPLE_TENANTS } = require('../utils/seed');
const { app } = require('../server');

let mongoServer;
let abcTenant;
let xyzTenant;
let abcAdminToken;
let abcAdminRefresh;
let abcManagerToken;
let abcViewerToken;
let xyzAdminToken;

beforeAll(async () => {
  let uri = process.env.TEST_MONGO_URI;
  if (!uri) {
    mongoServer = await MongoMemoryServer.create();
    uri = mongoServer.getUri();
  }
  setMasterUriOverride(uri);

  const masterConn = await connectMasterDB(uri);
  const { Tenant } = getMasterModels(masterConn);

  for (const data of SAMPLE_TENANTS) {
    const doc = await Tenant.findOneAndUpdate(
      { subdomain: data.subdomain },
      { $setOnInsert: data },
      { upsert: true, new: true }
    );
    if (doc.status === 'active') {
      await seedTenantWorkspace(doc);
    }
    if (doc.subdomain === 'abc') abcTenant = doc;
    if (doc.subdomain === 'xyz') xyzTenant = doc;
  }
});

afterAll(async () => {
  await closeAllTenantConnections();
  await closeMasterDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Week 1 & Week 2: Tenant Resolution, Dynamic DB Isolation & Branding', () => {
  test('resolves active tenant ABC from subdomain header/host', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'abc.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(200);
    expect(res.body.data.tenant.subdomain).toBe('abc');
    expect(res.body.data.tenant.branding.primaryColor).toBe('#2563EB');
  });

  test('resolves active tenant XYZ with isolated branding', async () => {
    const res = await request(app).get('/api/tenant/branding').set('Host', 'xyz.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(200);
    expect(res.body.data.companyName).toBe('XYZ Technologies');
    expect(res.body.data.primaryColor).toBe('#7C3AED');
  });

  test('returns 404 for unknown subdomain', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'ghost.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('TENANT_NOT_FOUND');
  });

  test('rejects inactive tenant with 403', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'inactive-co.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('TENANT_INACTIVE');
  });

  test('rejects reserved subdomain with 400', async () => {
    const res = await request(app).get('/api/tenant/me').set('Host', 'www.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SUBDOMAIN');
  });

  test('connects ABC to tenant_abc and XYZ to tenant_xyz with pooled reuse', async () => {
    const abcHealth = await request(app)
      .get('/api/tenant/health')
      .set('Host', 'abc.127.0.0.1.nip.io:5000');
    const xyzHealth = await request(app)
      .get('/api/tenant/health')
      .set('Host', 'xyz.127.0.0.1.nip.io:5000');

    expect(abcHealth.status).toBe(200);
    expect(abcHealth.body.data.databaseName).toBe('tenant_abc');
    expect(xyzHealth.status).toBe(200);
    expect(xyzHealth.body.data.databaseName).toBe('tenant_xyz');
    expect(getActiveTenantConnectionCount()).toBe(2);

    // Calling again reuses existing pooled connection
    const conn1 = await getTenantConnection('tenant_abc');
    const conn2 = await getTenantConnection('tenant_abc');
    expect(conn1).toBe(conn2);
  });

  test('rejects arbitrary invalid database name in connection manager', async () => {
    await expect(getTenantConnection('admin')).rejects.toThrow('Invalid tenant database identifier');
    await expect(getTenantConnection('../master')).rejects.toThrow('Invalid tenant database identifier');
  });
});

describe('Week 3: Authentication & Cross-Tenant JWT Protection', () => {
  test('logs in ABC admin, manager, viewer and XYZ admin', async () => {
    const [aAdmin, aMgr, aView, xAdmin] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .set('Host', 'abc.127.0.0.1.nip.io:5000')
        .send({ email: 'admin@abc.tenantos.local', password: 'ChangeMe!Admin123' }),
      request(app)
        .post('/api/auth/login')
        .set('Host', 'abc.127.0.0.1.nip.io:5000')
        .send({ email: 'manager@abc.tenantos.local', password: 'ChangeMe!Manager123' }),
      request(app)
        .post('/api/auth/login')
        .set('Host', 'abc.127.0.0.1.nip.io:5000')
        .send({ email: 'viewer@abc.tenantos.local', password: 'ChangeMe!Viewer123' }),
      request(app)
        .post('/api/auth/login')
        .set('Host', 'xyz.127.0.0.1.nip.io:5000')
        .send({ email: 'admin@xyz.tenantos.local', password: 'ChangeMe!Admin123' }),
    ]);

    expect(aAdmin.status).toBe(200);
    expect(aMgr.status).toBe(200);
    expect(aView.status).toBe(200);
    expect(xAdmin.status).toBe(200);

    abcAdminToken = aAdmin.body.data.accessToken;
    abcAdminRefresh = aAdmin.body.data.refreshToken;
    abcManagerToken = aMgr.body.data.accessToken;
    abcViewerToken = aView.body.data.accessToken;
    xyzAdminToken = xAdmin.body.data.accessToken;
  });

  test('rejects invalid password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ email: 'admin@abc.tenantos.local', password: 'WrongPassword1!' });
    expect(res.status).toBe(401);
  });

  test('rejects unauthenticated request with 401', async () => {
    const res = await request(app).get('/api/users').set('Host', 'abc.127.0.0.1.nip.io:5000');
    expect(res.status).toBe(401);
  });

  test('rejects expired JWT with 401 TOKEN_EXPIRED', async () => {
    const expired = jwt.sign(
      {
        sub: '000000000000000000000001',
        tenantId: String(abcTenant._id),
        subdomain: 'abc',
        tokenType: 'access',
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );
    const res = await request(app)
      .get('/api/auth/me')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  test('blocks cross-tenant JWT token (ABC token on XYZ workspace)', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Host', 'xyz.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CROSS_TENANT_FORBIDDEN');
  });

  test('rotates refresh token and blocks reuse of revoked token', async () => {
    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ refreshToken: abcAdminRefresh });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Reusing old refresh token must fail
    const reused = await request(app)
      .post('/api/auth/refresh')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ refreshToken: abcAdminRefresh });
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe('TOKEN_REUSE_DETECTED');
  });

  test('handles forgot password and reset password flow', async () => {
    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ email: 'viewer@abc.tenantos.local' });
    expect(forgot.status).toBe(200);
    const token = forgot.body.data.devResetToken;
    expect(token).toBeTruthy();

    const reset = await request(app)
      .post('/api/auth/reset-password')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ token, password: 'NewViewer!Pass99' });
    expect(reset.status).toBe(200);

    const relogin = await request(app)
      .post('/api/auth/login')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ email: 'viewer@abc.tenantos.local', password: 'NewViewer!Pass99' });
    expect(relogin.status).toBe(200);
    abcViewerToken = relogin.body.data.accessToken;
  });
});

describe('Week 3: Dynamic RBAC & Strict Data Isolation', () => {
  test('isolates user lists between ABC and XYZ', async () => {
    const [abcUsers, xyzUsers] = await Promise.all([
      request(app)
        .get('/api/users')
        .set('Host', 'abc.127.0.0.1.nip.io:5000')
        .set('Authorization', `Bearer ${abcAdminToken}`),
      request(app)
        .get('/api/users')
        .set('Host', 'xyz.127.0.0.1.nip.io:5000')
        .set('Authorization', `Bearer ${xyzAdminToken}`),
    ]);

    const abcEmails = abcUsers.body.data.users.map((u) => u.email);
    const xyzEmails = xyzUsers.body.data.users.map((u) => u.email);

    expect(abcEmails.some((e) => e.includes('@abc.'))).toBe(true);
    expect(abcEmails.some((e) => e.includes('@xyz.'))).toBe(false);
    expect(xyzEmails.some((e) => e.includes('@xyz.'))).toBe(true);
    expect(xyzEmails.some((e) => e.includes('@abc.'))).toBe(false);
  });

  test('enforces Viewer read-only permissions (403 on update/create)', async () => {
    const readRes = await request(app)
      .get('/api/users')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcViewerToken}`);
    expect(readRes.status).toBe(200);

    const updateBrandingRes = await request(app)
      .patch('/api/tenant/branding')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcViewerToken}`)
      .send({ primaryColor: '#000000' });
    expect(updateBrandingRes.status).toBe(403);
    expect(updateBrandingRes.body.error.code).toBe('FORBIDDEN');

    const billingRes = await request(app)
      .get('/api/billing/overview')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcViewerToken}`);
    expect(billingRes.status).toBe(403);
  });

  test('enforces Manager permissions (cannot create custom roles)', async () => {
    const createRoleRes = await request(app)
      .post('/api/rbac/roles')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcManagerToken}`)
      .send({ roleName: 'Rogue Role', permissions: ['users:delete'] });
    expect(createRoleRes.status).toBe(403);
  });

  test('blocks privilege escalation when Tenant Admin tries to grant platform:manage', async () => {
    const res = await request(app)
      .post('/api/rbac/roles')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({ roleName: 'Fake Super', permissions: ['platform:manage'] });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PRIVILEGE_ESCALATION_BLOCKED');
  });

  test('creates custom role, assigns user, and enforces custom permissions dynamically', async () => {
    const roleRes = await request(app)
      .post('/api/rbac/roles')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({
        roleName: 'Billing Auditor',
        description: 'Can read billing and usage only',
        permissions: ['billing:read', 'usage:read'],
      });
    expect(roleRes.status).toBe(201);
    const customRoleId = roleRes.body.data._id;

    const userRes = await request(app)
      .post('/api/users')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({
        name: 'Audit User',
        email: 'auditor@abc.tenantos.local',
        password: 'AuditUser!123',
        roleId: customRoleId,
      });
    expect(userRes.status).toBe(201);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .send({ email: 'auditor@abc.tenantos.local', password: 'AuditUser!123' });
    const auditorToken = loginRes.body.data.accessToken;

    const billingOk = await request(app)
      .get('/api/billing/overview')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(billingOk.status).toBe(200);

    const usersForbidden = await request(app)
      .get('/api/users')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(usersForbidden.status).toBe(403);
  });
});

describe('Week 4: Usage Tracking, Stripe Configuration & Idempotent Webhooks', () => {
  test('returns safe 503 when Stripe secret key is not configured', async () => {
    const res = await request(app)
      .post('/api/billing/checkout')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({ planId: 'enterprise' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('STRIPE_NOT_CONFIGURED');
  });

  test('tracks API usage per tenant and returns billing estimate', async () => {
    const res = await request(app)
      .get('/api/usage/summary')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.usage.trackedRequests).toBeGreaterThan(0);
    expect(res.body.data.usage.planLimit).toBe(50000);
    expect(res.body.data.billingEstimate.basePriceUsd).toBe(99);
  });

  test('prevents duplicate metered usage sync via idempotency key', async () => {
    const first = await request(app)
      .post('/api/billing/sync-usage')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(first.status).toBe(200);
    expect(first.body.data.duplicate).toBe(false);

    const second = await request(app)
      .post('/api/billing/sync-usage')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);
  });

  test('rejects tampered Stripe webhook signature with 400', async () => {
    const payload = JSON.stringify({ id: 'evt_bad_sig', type: 'invoice.paid', data: { object: {} } });
    const res = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=123,v1=deadbeef')
      .send(payload);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_STRIPE_SIGNATURE');
  });

  test('verifies valid Stripe webhook signature and processes events idempotently', async () => {
    const stripe = new Stripe('sk_test_dummy_for_signing_only');
    const eventPayload = JSON.stringify({
      id: 'evt_tenantos_invoice_001',
      type: 'invoice.paid',
      data: {
        object: {
          id: 'in_test_001',
          customer: 'cus_abc_test',
          number: 'INV-0001',
          amount_due: 9900,
          amount_paid: 9900,
          currency: 'usd',
          period_start: Math.floor(Date.now() / 1000),
          period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          metadata: { tenantId: String(abcTenant._id) },
        },
      },
    });

    const sig = stripe.webhooks.generateTestHeaderString({
      payload: eventPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });

    const first = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', sig)
      .send(eventPayload);
    expect(first.status).toBe(200);
    expect(first.body.data.duplicate).toBe(false);

    // Replay same event ID — must be skipped idempotently
    const second = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', sig)
      .send(eventPayload);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);

    // Invoice must appear in ABC billing overview
    const overview = await request(app)
      .get('/api/billing/overview')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(overview.body.data.invoices.some((inv) => inv.stripeInvoiceId === 'in_test_001')).toBe(
      true
    );

    // Invoice MUST NOT leak to XYZ billing overview
    const xyzOverview = await request(app)
      .get('/api/billing/overview')
      .set('Host', 'xyz.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${xyzAdminToken}`);
    expect(
      xyzOverview.body.data.invoices.some((inv) => inv.stripeInvoiceId === 'in_test_001')
    ).toBe(false);
  });

  test('enforces strict tenant isolation on employees CRUD, stats, and CSV export', async () => {
    const createRes = await request(app)
      .post('/api/employees')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({
        fullName: '=HYPERLINK("http://evil.test","Alice")',
        email: 'alice.day5@abc.tenantos.local',
        department: 'Engineering',
        designation: 'Staff Engineer',
      });
    expect(createRes.status).toBe(201);
    const empId = createRes.body.data.id;

    // Duplicate email rejected within same tenant
    const dupRes = await request(app)
      .post('/api/employees')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({
        fullName: 'Alice Clone',
        email: 'alice.day5@abc.tenantos.local',
        department: 'Engineering',
      });
    expect(dupRes.status).toBe(409);

    // Cross-tenant isolation: XYZ MUST NOT see or delete ABC employee
    const xyzList = await request(app)
      .get('/api/employees')
      .set('Host', 'xyz.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${xyzAdminToken}`);
    expect(xyzList.status).toBe(200);
    expect(xyzList.body.data.some((e) => e.id === empId)).toBe(false);

    const xyzDelete = await request(app)
      .delete(`/api/employees/${empId}`)
      .set('Host', 'xyz.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${xyzAdminToken}`);
    expect(xyzDelete.status).toBe(404);

    // Stats endpoint returns isolated counts
    const statsRes = await request(app)
      .get('/api/employees/stats')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.total).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.departments.some((d) => d.department === 'Engineering')).toBe(true);

    // CSV export neutralizes formula injection
    const csvRes = await request(app)
      .get('/api/employees/export')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=HYPERLINK(");

    // Cleanup employee inside ABC
    const delRes = await request(app)
      .delete(`/api/employees/${empId}`)
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(delRes.status).toBe(200);
  });

  test('enforces strict tenant isolation on documents CRUD', async () => {
    const createRes = await request(app)
      .post('/api/documents')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({
        title: 'Security Policy 2026',
        category: 'compliance',
        contentSummary: 'Internal ABC tenant policy',
      });
    expect(createRes.status).toBe(201);
    const docId = createRes.body.data.id;

    // XYZ MUST NOT see ABC document
    const xyzDocs = await request(app)
      .get('/api/documents')
      .set('Host', 'xyz.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${xyzAdminToken}`);
    expect(xyzDocs.status).toBe(200);
    expect(xyzDocs.body.data.some((d) => d.id === docId)).toBe(false);

    const patchRes = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`)
      .send({ category: 'legal', contentSummary: '=SUM(A1:A5)' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.category).toBe('legal');

    // Stats endpoint returns isolated category breakdown
    const statsRes = await request(app)
      .get('/api/documents/stats')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.total).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.categories.some((c) => c.category === 'legal')).toBe(true);

    // CSV export neutralizes formula injection
    const csvRes = await request(app)
      .get('/api/documents/export')
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=SUM(A1:A5)");

    const delRes = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('Host', 'abc.127.0.0.1.nip.io:5000')
      .set('Authorization', `Bearer ${abcAdminToken}`);
    expect(delRes.status).toBe(200);
  });
});
