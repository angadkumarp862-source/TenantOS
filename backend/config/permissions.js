// Canonical granular permissions using Subject -> Action -> Resource model
const DEFAULT_PERMISSIONS = [
  // Users
  { permissionName: 'users:create', subject: 'User', action: 'create', resource: 'Users', description: 'Add or invite new users in the tenant workspace' },
  { permissionName: 'users:read', subject: 'User', action: 'read', resource: 'Users', description: 'View tenant users and user details' },
  { permissionName: 'users:update', subject: 'User', action: 'update', resource: 'Users', description: 'Update user profiles, status, and assigned roles' },
  { permissionName: 'users:delete', subject: 'User', action: 'delete', resource: 'Users', description: 'Delete or deactivate tenant users' },

  // Roles & Permissions
  { permissionName: 'roles:create', subject: 'Role', action: 'create', resource: 'Roles', description: 'Create custom roles for the tenant' },
  { permissionName: 'roles:read', subject: 'Role', action: 'read', resource: 'Roles', description: 'View roles and permission matrix' },
  { permissionName: 'roles:update', subject: 'Role', action: 'update', resource: 'Roles', description: 'Edit custom roles and assign permissions' },
  { permissionName: 'roles:delete', subject: 'Role', action: 'delete', resource: 'Roles', description: 'Delete custom roles' },

  // Billing
  { permissionName: 'billing:read', subject: 'Billing', action: 'read', resource: 'Billing', description: 'View subscription plans, invoices, and billing history' },
  { permissionName: 'billing:update', subject: 'Billing', action: 'update', resource: 'Billing', description: 'Manage Stripe subscriptions, upgrades, and cancellations' },

  // Usage & Reports
  { permissionName: 'usage:read', subject: 'Usage', action: 'read', resource: 'Usage', description: 'View API usage analytics and billing period consumption' },
  { permissionName: 'usage:manage', subject: 'Usage', action: 'manage', resource: 'Usage', description: 'Trigger metered usage synchronization with Stripe' },
  { permissionName: 'reports:read', subject: 'Reports', action: 'read', resource: 'Reports', description: 'View dashboard KPIs and operational reports' },

  // Settings & Branding
  { permissionName: 'settings:read', subject: 'Settings', action: 'read', resource: 'Settings', description: 'View tenant configuration and branding' },
  { permissionName: 'settings:update', subject: 'Settings', action: 'update', resource: 'Settings', description: 'Update tenant settings and white-label branding' },

  // Platform-level (Super Admin only)
  { permissionName: 'platform:read', subject: 'Platform', action: 'read', resource: 'Platform', description: 'View platform tenants and system metrics' },
  { permissionName: 'platform:manage', subject: 'Platform', action: 'manage', resource: 'Platform', description: 'Manage platform tenants and global subscription status' },
];

const PLATFORM_PERMISSION_NAMES = new Set(['platform:read', 'platform:manage']);

const DEFAULT_ROLES = [
  {
    roleName: 'Super Admin',
    description: 'Platform-level administrator with full access to tenants, subscriptions, RBAC, and settings.',
    isSystem: true,
    permissions: DEFAULT_PERMISSIONS.map((p) => p.permissionName),
  },
  {
    roleName: 'Tenant Admin',
    description: 'Company administrator managing users, custom roles, permissions, settings, branding, and billing.',
    isSystem: true,
    permissions: DEFAULT_PERMISSIONS.filter((p) => !PLATFORM_PERMISSION_NAMES.has(p.permissionName)).map(
      (p) => p.permissionName
    ),
  },
  {
    roleName: 'Manager',
    description: 'Operational manager with access to team visibility, reports, usage analytics, and settings read.',
    isSystem: true,
    permissions: [
      'users:read',
      'users:update',
      'roles:read',
      'billing:read',
      'usage:read',
      'reports:read',
      'settings:read',
    ],
  },
  {
    roleName: 'Viewer',
    description: 'Read-only access to permitted workspace modules and reports.',
    isSystem: true,
    permissions: ['users:read', 'roles:read', 'usage:read', 'reports:read', 'settings:read'],
  },
];

module.exports = {
  DEFAULT_PERMISSIONS,
  PLATFORM_PERMISSION_NAMES,
  DEFAULT_ROLES,
};
