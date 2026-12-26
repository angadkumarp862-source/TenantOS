import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Mail,
  Search,
  Edit2,
  Trash2,
  Eye,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/tenant';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import LoadingScreen from '../../components/LoadingScreen';

function UsersPage() {
  const { hasPermission, user: currentUser } = useAuth();
  const canCreate = hasPermission('users:create');
  const canUpdate = hasPermission('users:update');
  const canDelete = hasPermission('users:delete');
  const canReadRoles = hasPermission('roles:read');

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalMode, setModalMode] = useState(null); // 'create' | 'invite' | 'edit' | 'view'
  const [selectedUser, setSelectedUser] = useState(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    roleId: '',
    jobTitle: '',
    status: 'active',
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.roleId = roleFilter;
      if (statusFilter) params.status = statusFilter;

      const requests = [api.get('/users', { params })];
      if (canReadRoles) requests.push(api.get('/rbac/roles'));

      const [usersRes, rolesRes] = await Promise.all(requests);
      setUsers(usersRes.data.data.users || []);
      if (rolesRes) {
        setRoles(rolesRes.data.data || []);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, canReadRoles]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = (mode) => {
    setSelectedUser(null);
    setForm({
      name: '',
      email: '',
      password: '',
      roleId: roles.find((r) => r.roleName === 'Viewer')?.id || roles[0]?.id || '',
      jobTitle: '',
      status: mode === 'invite' ? 'invited' : 'active',
    });
    setModalMode(mode);
  };

  const openEdit = (u) => {
    setSelectedUser(u);
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      roleId: u.role?.id || '',
      jobTitle: u.jobTitle || '',
      status: u.status,
    });
    setModalMode('edit');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (modalMode === 'create') {
        await api.post('/users', {
          name: form.name,
          email: form.email,
          password: form.password || undefined,
          roleId: form.roleId,
          jobTitle: form.jobTitle,
          status: form.status,
        });
        setNotice('User added successfully.');
      } else if (modalMode === 'invite') {
        const res = await api.post('/users/invite', {
          name: form.name,
          email: form.email,
          roleId: form.roleId,
          jobTitle: form.jobTitle,
        });
        const devToken = res.data.data?.devInviteToken;
        setNotice(
          devToken
            ? `User invited. Dev invite token: ${devToken}`
            : 'User invitation created successfully.'
        );
      } else if (modalMode === 'edit' && selectedUser) {
        await api.patch(`/users/${selectedUser.id}`, {
          name: form.name,
          roleId: form.roleId,
          jobTitle: form.jobTitle,
          status: form.status,
        });
        setNotice('User updated successfully.');
      }
      setModalMode(null);
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (u) => {
    setError('');
    setNotice('');
    const nextStatus = u.status === 'active' ? 'deactivated' : 'active';
    try {
      await api.patch(`/users/${u.id}`, { status: nextStatus });
      setNotice(`User ${u.name} is now ${nextStatus}.`);
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Permanently delete ${u.name} (${u.email}) from this tenant?`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/users/${u.id}`);
      setNotice('User deleted.');
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>User Management</h1>
          <p className="muted-text">Manage users, invitations, and role assignments inside your company.</p>
        </div>
        {canCreate && (
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => openCreate('invite')}>
              <Mail size={16} /> Invite User
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openCreate('create')}>
              <UserPlus size={16} /> Add User
            </button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success break-all">{notice}</div>}

      <article className="card">
        <div className="filter-bar">
          <div className="input-icon-wrap filter-search">
            <Search size={16} className="input-icon" />
            <input
              placeholder="Search name, email or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {canReadRoles && (
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">All Roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          )}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>

        {loading ? (
          <LoadingScreen message="Loading tenant users..." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center muted-text">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="table-user">
                          <strong>{u.name}</strong>
                          <span className="muted-text text-sm">{u.email}</span>
                        </div>
                      </td>
                      <td>
                        <span className="role-chip">{u.role?.roleName || 'Unassigned'}</span>
                      </td>
                      <td>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="text-sm muted-text">{formatDateTime(u.lastLoginAt)}</td>
                      <td>
                        <div className="action-row">
                          <button
                            type="button"
                            className="icon-btn"
                            title="View details"
                            onClick={() => {
                              setSelectedUser(u);
                              setModalMode('view');
                            }}
                          >
                            <Eye size={16} />
                          </button>
                          {canUpdate && (
                            <>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit user"
                                onClick={() => openEdit(u)}
                              >
                                <Edit2 size={16} />
                              </button>
                              {u.id !== currentUser?.id && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={u.status === 'active' ? 'Deactivate' : 'Activate'}
                                  onClick={() => toggleStatus(u)}
                                >
                                  {u.status === 'active' ? (
                                    <Ban size={16} />
                                  ) : (
                                    <CheckCircle2 size={16} />
                                  )}
                                </button>
                              )}
                            </>
                          )}
                          {canDelete && u.id !== currentUser?.id && (
                            <button
                              type="button"
                              className="icon-btn icon-danger"
                              title="Delete user"
                              onClick={() => handleDelete(u)}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <Modal
        open={modalMode === 'create' || modalMode === 'invite' || modalMode === 'edit'}
        title={
          modalMode === 'create'
            ? 'Add New User'
            : modalMode === 'invite'
            ? 'Invite User'
            : `Edit ${selectedUser?.name}`
        }
        onClose={() => setModalMode(null)}
      >
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label>Full Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          {modalMode !== 'edit' && (
            <div className="form-group">
              <label>Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
          )}

          {modalMode === 'create' && (
            <div className="form-group">
              <label>Initial Password (optional — auto-generated if empty)</label>
              <input
                type="password"
                minLength={8}
                placeholder="Min 8 chars, upper, lower & number"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          )}

          <div className="form-group">
            <label>Job Title</label>
            <input
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              placeholder="e.g. Sales Lead"
            />
          </div>

          <div className="form-group">
            <label>Role</label>
            <select
              required
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>

          {modalMode === 'edit' && (
            <div className="form-group">
              <label>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="invited">Invited</option>
                <option value="deactivated">Deactivated</option>
              </select>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalMode(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : modalMode === 'invite' ? 'Send Invite' : 'Save User'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modalMode === 'view' && Boolean(selectedUser)}
        title="User Details"
        onClose={() => setModalMode(null)}
      >
        {selectedUser && (
          <div className="detail-stack">
            <div className="detail-row">
              <span>Name</span>
              <strong>{selectedUser.name}</strong>
            </div>
            <div className="detail-row">
              <span>Email</span>
              <strong>{selectedUser.email}</strong>
            </div>
            <div className="detail-row">
              <span>Role</span>
              <span className="role-chip">{selectedUser.role?.roleName}</span>
            </div>
            <div className="detail-row">
              <span>Status</span>
              <StatusBadge status={selectedUser.status} />
            </div>
            <div className="detail-row">
              <span>Last Login</span>
              <strong>{formatDateTime(selectedUser.lastLoginAt)}</strong>
            </div>
            <div>
              <span className="muted-text text-sm">Granted Permissions</span>
              <div className="chip-grid">
                {(selectedUser.permissions || []).map((perm) => (
                  <code key={perm} className="perm-chip">
                    {perm}
                  </code>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default UsersPage;
