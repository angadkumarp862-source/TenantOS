import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, Shield } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PermissionMatrix from '../../components/PermissionMatrix';
import Modal from '../../components/Modal';
import LoadingScreen from '../../components/LoadingScreen';

function RolesPage() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('roles:create');
  const canUpdate = hasPermission('roles:update');
  const canDelete = hasPermission('roles:delete');

  const [tab, setTab] = useState('roles'); // 'roles' | 'catalog'
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [form, setForm] = useState({ roleName: '', description: '', permissions: [] });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rolesRes, permsRes] = await Promise.all([
        api.get('/rbac/roles', { params: search.trim() ? { search: search.trim() } : {} }),
        api.get('/rbac/permissions'),
      ]);
      setRoles(rolesRes.data.data || []);
      setPermissions(permsRes.data.data || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingRole(null);
    setForm({ roleName: '', description: '', permissions: [] });
    setModalOpen(true);
  };

  const openEdit = (role) => {
    setEditingRole(role);
    setForm({
      roleName: role.roleName,
      description: role.description || '',
      permissions: (role.permissions || []).map((p) => p.permissionName),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingRole) {
        await api.patch(`/rbac/roles/${editingRole.id}`, form);
        setNotice(`Role "${form.roleName}" updated.`);
      } else {
        await api.post('/rbac/roles', form);
        setNotice(`Custom role "${form.roleName}" created.`);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (role) => {
    if (!window.confirm(`Delete custom role "${role.roleName}"?`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/rbac/roles/${role.id}`);
      setNotice(`Role "${role.roleName}" deleted.`);
      loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Roles & Permissions</h1>
          <p className="muted-text">
            Dynamic RBAC engine using Subject → Action → Resource permissions.
          </p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Create Custom Role
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="tab-row tab-row-inline">
        <button
          type="button"
          className={`tab-btn ${tab === 'roles' ? 'tab-btn-active' : ''}`}
          onClick={() => setTab('roles')}
        >
          Roles ({roles.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'catalog' ? 'tab-btn-active' : ''}`}
          onClick={() => setTab('catalog')}
        >
          Permission Catalog ({permissions.length})
        </button>
      </div>

      {tab === 'roles' ? (
        <article className="card">
          <div className="filter-bar">
            <div className="input-icon-wrap filter-search">
              <Search size={16} className="input-icon" />
              <input
                placeholder="Search roles..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <LoadingScreen message="Loading RBAC roles..." />
          ) : (
            <div className="roles-grid">
              {roles.map((role) => (
                <article key={role.id} className="role-card">
                  <div className="role-card-top">
                    <div className="role-title-row">
                      <Shield size={18} className="icon-primary" />
                      <h3>{role.roleName}</h3>
                      {role.isSystem && <span className="badge badge-info">System</span>}
                    </div>
                    <div className="action-row">
                      {canUpdate && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit permissions"
                          onClick={() => openEdit(role)}
                        >
                          <Edit2 size={15} />
                        </button>
                      )}
                      {canDelete && !role.isSystem && (
                        <button
                          type="button"
                          className="icon-btn icon-danger"
                          title="Delete role"
                          onClick={() => handleDelete(role)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="muted-text text-sm">{role.description || 'No description provided.'}</p>
                  <div className="role-meta">
                    <span>
                      <strong>{role.userCount || 0}</strong> user(s)
                    </span>
                    <span>
                      <strong>{role.permissions?.length || 0}</strong> permission(s)
                    </span>
                  </div>
                  <div className="chip-grid">
                    {(role.permissions || []).slice(0, 6).map((p) => (
                      <code key={p.permissionName} className="perm-chip">
                        {p.permissionName}
                      </code>
                    ))}
                    {(role.permissions?.length || 0) > 6 && (
                      <span className="muted-text text-sm">
                        +{role.permissions.length - 6} more
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </article>
      ) : (
        <article className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Permission</th>
                  <th>Subject</th>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {permissions.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <code>{p.permissionName}</code>
                    </td>
                    <td>{p.subject}</td>
                    <td>
                      <span className="method-pill">{p.action}</span>
                    </td>
                    <td>{p.resource}</td>
                    <td className="muted-text text-sm">{p.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      <Modal
        open={modalOpen}
        title={editingRole ? `Edit Role: ${editingRole.roleName}` : 'Create Custom Role'}
        subtitle="Configure module-level permissions using the dynamic checkbox matrix."
        onClose={() => setModalOpen(false)}
        maxWidth={760}
      >
        <form onSubmit={handleSave} className="modal-form">
          <div className="grid-2-col">
            <div className="form-group">
              <label>Role Name</label>
              <input
                required
                disabled={Boolean(editingRole?.isSystem)}
                value={form.roleName}
                onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                placeholder="e.g. Finance Analyst"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What this role can do"
              />
            </div>
          </div>

          <div className="form-group">
            <label>Permission Matrix ({form.permissions.length} selected)</label>
            <PermissionMatrix
              permissions={permissions}
              selected={form.permissions}
              onChange={(next) => setForm({ ...form, permissions: next })}
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingRole ? 'Save Changes' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default RolesPage;
