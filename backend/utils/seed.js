const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { connectMasterDB, closeMasterDB } = require('../config/masterDB');
const { getTenantConnection, closeAllTenantConnections } = require('../config/tenantDB');
const { getMasterModels } = require('../models/masterModels');
const { registerTenantModels } = require('../models/tenantModels');
const { ensureTenantRbacSeeded } = require('../services/rbacService');
const { getCurrentBillingPeriod, getUsageDate } = require('../services/usageService');

const SAMPLE_TENANTS = [
  {
    companyName: 'ABC Corporation',
    subdomain: 'abc',
    databaseName: 'tenant_abc',
    status: 'active',
    branding: {
      companyName: 'ABC Corporation',
      logo: '',
      primaryColor: '#2563EB',
      secondaryColor: '#1E40AF',
      backgroundColor: '#F8FAFC',
      textColor: '#0F172A',
    },
    settings: {
      allowSelfRegistration: true,
      defaultRoleName: 'Viewer',
      usageTrackingEnabled: true,
      notifyOnLimitPercent: 80,
      supportEmail: 'support@abc-corp.example',
    },
    subscription: {
      planId: 'professional',
      status: 'active',
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  {
    companyName: 'XYZ Technologies',
    subdomain: 'xyz',
    databaseName: 'tenant_xyz',
    status: 'active',
    branding: {
      companyName: 'XYZ Technologies',
      logo: '',
      primaryColor: '#7C3AED',
      secondaryColor: '#5B21B6',
      backgroundColor: '#FAF5FF',
      textColor: '#1E1B4B',
    },
    settings: {
      allowSelfRegistration: true,
      defaultRoleName: 'Viewer',
      usageTrackingEnabled: true,
      notifyOnLimitPercent: 85,
      supportEmail: 'support@xyz-tech.example',
    },
    subscription: {
      planId: 'enterprise',
      status: 'active',
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  {
    companyName: 'Inactive Co',
    subdomain: 'inactive-co',
    databaseName: 'tenant_inactive_co',
    status: 'inactive',
    branding: {
      companyName: 'Inactive Co',
      logo: '',
      primaryColor: '#059669',
      secondaryColor: '#047857',
      backgroundColor: '#F0FDF4',
      textColor: '#064E3B',
    },
    settings: {
      allowSelfRegistration: false,
      defaultRoleName: 'Viewer',
      usageTrackingEnabled: true,
      notifyOnLimitPercent: 80,
      supportEmail: 'support@inactive-co.example',
    },
    subscription: {
      planId: 'starter',
      status: 'canceled',
    },
  },
];

const seedTenantWorkspace = async (tenant) => {
  const conn = await getTenantConnection(tenant.databaseName);
  const models = registerTenantModels(conn);
  const tenantId = String(tenant._id);

  await ensureTenantRbacSeeded(models, tenantId);

  const roles = await models.Role.find({ tenantId }).lean();
  const roleByName = new Map(roles.map((r) => [r.roleName, r._id]));

  const defaultUsers = [
    {
      name: `${tenant.subdomain.toUpperCase()} Super Admin`,
      email: `superadmin@${tenant.subdomain}.tenantos.local`,
      password: process.env.SEED_SUPER_ADMIN_PASSWORD || 'ChangeMe!Super123',
      roleName: 'Super Admin',
      jobTitle: 'Platform Owner',
    },
    {
      name: `${tenant.subdomain.toUpperCase()} Admin`,
      email: `admin@${tenant.subdomain}.tenantos.local`,
      password: process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!Admin123',
      roleName: 'Tenant Admin',
      jobTitle: 'Workspace Administrator',
    },
    {
      name: `${tenant.subdomain.toUpperCase()} Manager`,
      email: `manager@${tenant.subdomain}.tenantos.local`,
      password: process.env.SEED_MANAGER_PASSWORD || 'ChangeMe!Manager123',
      roleName: 'Manager',
      jobTitle: 'Operations Manager',
    },
    {
      name: `${tenant.subdomain.toUpperCase()} Viewer`,
      email: `viewer@${tenant.subdomain}.tenantos.local`,
      password: process.env.SEED_VIEWER_PASSWORD || 'ChangeMe!Viewer123',
      roleName: 'Viewer',
      jobTitle: 'Read-Only Analyst',
    },
  ];

  for (const u of defaultUsers) {
    const exists = await models.User.findOne({ email: u.email }).lean();
    if (!exists) {
      const passwordHash = await bcrypt.hash(u.password, env.BCRYPT_ROUNDS);
      await models.User.create({
        name: u.name,
        email: u.email,
        passwordHash,
        role: roleByName.get(u.roleName),
        tenantId,
        status: 'active',
        jobTitle: u.jobTitle,
      });
    }
  }

  // Ensure Week 2 collections contain rich, distinct, company-specific isolated records
  const companyData =
    tenant.subdomain === 'abc'
      ? {
          employees: [
            { fullName: 'Aarav Sharma', email: 'aarav.sharma@abc.tenantos.local', department: 'Finance', designation: 'VP Finance' },
            { fullName: 'Priya Patel', email: 'priya.patel@abc.tenantos.local', department: 'Risk', designation: 'Senior Risk Analyst' },
            { fullName: 'Rohan Verma', email: 'rohan.verma@abc.tenantos.local', department: 'Payroll', designation: 'Payroll Automation Lead' },
            { fullName: 'Neha Gupta', email: 'neha.gupta@abc.tenantos.local', department: 'Compliance', designation: 'Compliance Officer' },
            { fullName: 'Karan Mehta', email: 'karan.mehta@abc.tenantos.local', department: 'Engineering', designation: 'FinTech Architect' },
          ],
          documents: [
            { title: 'Q4 Audit Compliance Checklist', category: 'compliance', contentSummary: 'Annual financial controls, GST reconciliation, and SOX readiness procedures exclusively for ABC Corporation.' },
            { title: 'Payroll Automation SOP v3.2', category: 'operations', contentSummary: 'End-to-end automated salary disbursement, TDS deduction, and bank settlement workflow.' },
            { title: 'RBI Data Localization Policy', category: 'legal', contentSummary: 'Strict banking data residency and tenant encryption guidelines for ABC enterprise clients.' },
            { title: 'ABC Enterprise Security Handbook', category: 'policy', contentSummary: 'Internal access governance, role matrix rules, and quarterly audit calendar for ABC staff.' },
          ],
          settings: [
            { key: 'workspace_industry', value: 'FinTech & Payroll Automation', category: 'profile' },
            { key: 'workspace_tagline', value: 'Smart Finance, Compliance & Payroll at Scale', category: 'profile' },
            { key: 'workspace_timezone', value: 'Asia/Kolkata', category: 'general' },
          ],
        }
      : {
          employees: [
            { fullName: 'Maya Krishnan', email: 'maya.krishnan@xyz.tenantos.local', department: 'AI Research', designation: 'Head of AI' },
            { fullName: 'Siddharth Nair', email: 'siddharth.nair@xyz.tenantos.local', department: 'Cloud Infra', designation: 'Principal SRE' },
            { fullName: 'Ananya Iyer', email: 'ananya.iyer@xyz.tenantos.local', department: 'MLOps', designation: 'Staff MLOps Engineer' },
            { fullName: 'Vikram Joshi', email: 'vikram.joshi@xyz.tenantos.local', department: 'Cloud Infra', designation: 'GPU Cluster Lead' },
            { fullName: 'Divya Reddy', email: 'divya.reddy@xyz.tenantos.local', department: 'Developer Relations', designation: 'Developer Advocate' },
            { fullName: 'Kabir Malhotra', email: 'kabir.malhotra@xyz.tenantos.local', department: 'Design', designation: 'Product Designer' },
          ],
          documents: [
            { title: 'LLM Inference Scaling Playbook', category: 'engineering', contentSummary: 'Autoscaling GPU pods, KV-cache optimization, and latency SLAs for XYZ AI Cloud customers.' },
            { title: 'Kubernetes Multi-Region Runbook', category: 'devops', contentSummary: 'Failover procedures, Terraform state isolation, and zero-downtime deployment strategy.' },
            { title: 'XYZ API Rate Limit SLA v2', category: 'product', contentSummary: 'Enterprise tier burst limits, metered billing thresholds, and webhook retry guarantees.' },
            { title: 'Model Governance Whitepaper', category: 'policy', contentSummary: 'Safety evaluation, dataset lineage tracking, and responsible AI deployment checklist.' },
          ],
          settings: [
            { key: 'workspace_industry', value: 'AI Cloud & MLOps Platform', category: 'profile' },
            { key: 'workspace_tagline', value: 'High-Scale GPU Infrastructure & AI Pipelines', category: 'profile' },
            { key: 'workspace_timezone', value: 'America/Los_Angeles', category: 'general' },
          ],
        };

  for (const emp of companyData.employees) {
    await models.Employee.updateOne(
      { email: emp.email },
      { $setOnInsert: { ...emp, status: 'active', tenantId } },
      { upsert: true }
    );
  }

  for (const s of companyData.settings) {
    await models.Setting.updateOne(
      { key: s.key },
      { $setOnInsert: { ...s, tenantId } },
      { upsert: true }
    );
  }

  for (const doc of companyData.documents) {
    await models.Document.updateOne(
      { title: doc.title },
      { $setOnInsert: { ...doc, tenantId } },
      { upsert: true }
    );
  }

  // Seed lightweight usage chart data if none exists yet
  const existingLogs = await models.UsageLog.countDocuments({ tenantId });
  if (existingLogs === 0) {
    const period = getCurrentBillingPeriod();
    const logs = [];
    for (let i = 10; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const count = tenant.subdomain === 'abc' ? 120 + i * 18 : 260 + i * 35;
      logs.push({
        tenantId,
        endpoint: '/api/users',
        method: 'GET',
        statusCode: 200,
        usageDate: getUsageDate(d),
        billingPeriod: period,
        requestCount: count,
        billable: true,
      });
    }
    await models.UsageLog.insertMany(logs);
  }
};

const runSeed = async () => {
  const masterConn = await connectMasterDB();
  const { Tenant } = getMasterModels(masterConn);

  for (const data of SAMPLE_TENANTS) {
    const tenant = await Tenant.findOneAndUpdate(
      { subdomain: data.subdomain },
      { $setOnInsert: data },
      { upsert: true, new: true }
    );

    if (tenant.status === 'active') {
      await seedTenantWorkspace(tenant);
    }
    console.log(`[Seed] Verified tenant: ${tenant.subdomain} (${tenant.databaseName}) [${tenant.status}]`);
  }

  console.log('\n[Seed] Complete! Demo logins (use on matching subdomain):');
  console.log('  ABC: http://abc.127.0.0.1.nip.io:5173 -> admin@abc.tenantos.local / ChangeMe!Admin123');
  console.log('  XYZ: http://xyz.127.0.0.1.nip.io:5173 -> admin@xyz.tenantos.local / ChangeMe!Admin123');
  console.log('  Super Admin: superadmin@abc.tenantos.local / ChangeMe!Super123');
};

if (require.main === module) {
  runSeed()
    .catch((err) => {
      console.error('[Seed] Failed:', err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeAllTenantConnections();
      await closeMasterDB();
    });
}

module.exports = { runSeed, seedTenantWorkspace, SAMPLE_TENANTS };
