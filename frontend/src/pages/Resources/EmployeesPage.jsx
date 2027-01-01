import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, Plus, Search, Edit2, Trash2, Building2, Mail, Download, Users, UserCheck, UserX } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { getInitials } from '../../utils/tenant';
import Modal from '../../components/Modal';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import LoadingScreen from '../../components/LoadingScreen';

function EmployeesPage() {
  const { branding, subdomain } = useTenantTheme();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('users:create');
  const canUpdate = hasPermission('users:update');
  const canDelete = hasPermission('users:delete');

  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, departments: [] });
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    department: '',
    designation: '',
    status: 'active',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (department) params.department = department;
      const [res, statsRes] = await Promise.all([
        api.get('/employees', { params }),
        api.get('/employees/stats').catch(() => null),
      ]);
      setEmployees(res.data.data || []);
      if (statsRes?.data?.data) {
        setStats(statsRes.data.data);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, department]);

  useEffect(() => {
    load();
  }, [load]);

  const departments = useMemo(() => {
    const set = new Set(employees.map((e) => e.department).filter(Boolean));
    return Array.from(set).sort();
  }, [employees]);

  const openCreate = () => {
    setEditing(null);
    setForm({ fullName: '', email: '', department: '', designation: '', status: 'active' });
    setModalOpen(true);
  };

  const openEdit = (emp) => {
    setEditing(emp);
    setForm({
      fullName: emp.fullName,
      email: emp.email,
      department: emp.department || '',
      designation: emp.designation || '',
      status: emp.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editing) {
        await api.patch(`/employees/${editing.id}`, {
          fullName: form.fullName,
          department: form.department,
          designation: form.designation,
          status: form.status,
        });
        setNotice(`Updated employee "${form.fullName}".`);
      } else {
        await api.post('/employees', form);
        setNotice(`Added employee "${form.fullName}" to ${branding.companyName}.`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    setError('');
    try {
      const params = {};
      if (department) params.department = department;
      const res = await api.get('/employees/export', { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `employees-${subdomain}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDelete = async (emp) => {
    if (!window.confirm(`Remove "${emp.fullName}" from ${branding.companyName}?`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/employees/${emp.id}`);
      setNotice(`Removed "${emp.fullName}".`);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>{branding.companyName} — Team Directory</h1>
          <p className="muted-text">
            Strictly isolated employee records stored inside database <code>tenant_{subdomain.replace(/-/g, '_')}</code>.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <Download size={16} /> Export CSV
          </button>
          {canCreate && (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> Add Employee
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="stats-grid">
        <StatCard icon={Users} label="Total Employees" value={stats.total} helper="Isolated to this tenant" accent />
        <StatCard icon={UserCheck} label="Active Staff" value={stats.active} helper="Currently active" />
        <StatCard icon={UserX} label="Inactive" value={stats.inactive} helper="Offboarded / paused" />
        <StatCard
          icon={Building2}
          label="Departments"
          value={stats.departments.length}
          helper={stats.departments[0] ? `Top: ${stats.departments[0].department} (${stats.departments[0].count})` : 'No departments yet'}
        />
      </div>

      <article className="card">
        <div className="filter-bar">
          <div className="input-icon-wrap filter-search">
            <Search size={16} className="input-icon" />
            <input
              placeholder="Search name, email, department, or role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <LoadingScreen message="Loading company employees..." />
        ) : employees.length === 0 ? (
          <div className="empty-state">
            <Briefcase size={34} className="icon-primary" />
            <h3>No Employees Found</h3>
            <p className="muted-text text-sm">Try clearing filters or add a new team member.</p>
          </div>
        ) : (
          <div className="entity-grid">
            {employees.map((emp) => (
              <article key={emp.id} className="entity-card">
                <div className="entity-card-top">
                  <div className="entity-avatar">{getInitials(emp.fullName)}</div>
                  <div className="entity-title-wrap">
                    <strong>{emp.fullName}</strong>
                    <span className="muted-text text-sm">{emp.designation || 'Team Member'}</span>
                  </div>
                  <StatusBadge status={emp.status} />
                </div>

                <div className="entity-meta-list">
                  <div>
                    <Building2 size={14} className="icon-primary" />
                    <span>{emp.department || 'General'}</span>
                  </div>
                  <div>
                    <Mail size={14} className="muted-text" />
                    <span className="truncate">{emp.email}</span>
                  </div>
                </div>

                {(canUpdate || canDelete) && (
                  <div className="entity-actions">
                    {canUpdate && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEdit(emp)}
                      >
                        <Edit2 size={13} /> Edit
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => handleDelete(emp)}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </article>

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.fullName}` : `Add Employee to ${branding.companyName}`}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="modal-form">
          <div className="form-group">
            <label>Full Name</label>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </div>
          {!editing && (
            <div className="form-group">
              <label>Work Email</label>
              <input
                type="email"
                required
                placeholder={`name@${subdomain}.tenantos.local`}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
          )}
          <div className="grid-2-col">
            <div className="form-group">
              <label>Department</label>
              <input
                required
                placeholder="e.g. Engineering, Finance"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Designation</label>
              <input
                placeholder="e.g. Principal Architect"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
              />
            </div>
          </div>
          {editing && (
            <div className="form-group">
              <label>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          )}
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Employee'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default EmployeesPage;
