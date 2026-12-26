import React, { useEffect, useState } from 'react';
import { Palette, Building2, Globe } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../../components/BrandLogo';
import StatusBadge from '../../components/StatusBadge';
import LoadingScreen from '../../components/LoadingScreen';

function SettingsPage() {
  const { updateBrandingState, previewBranding } = useTenantTheme();
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission('settings:update');
  const isPlatformAdmin = hasPermission('platform:read');
  const canManagePlatform = hasPermission('platform:manage');

  const [tab, setTab] = useState('branding');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [brandingForm, setBrandingForm] = useState({
    companyName: '',
    logo: '',
    primaryColor: '#2563EB',
    secondaryColor: '#1E40AF',
    backgroundColor: '#F8FAFC',
    textColor: '#0F172A',
  });

  const [settingsForm, setSettingsForm] = useState({
    companyName: '',
    allowSelfRegistration: true,
    defaultRoleName: 'Viewer',
    usageTrackingEnabled: true,
    notifyOnLimitPercent: 80,
    supportEmail: '',
  });

  const [platformTenants, setPlatformTenants] = useState([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/tenant/settings');
        const data = res.data.data;
        setBrandingForm(data.branding);
        setSettingsForm({
          companyName: data.companyName,
          ...data.settings,
        });
        if (isPlatformAdmin) {
          const pRes = await api.get('/tenant/platform/tenants');
          setPlatformTenants(pRes.data.data || []);
        }
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [isPlatformAdmin]);

  const handleBrandingChange = (field, value) => {
    const next = { ...brandingForm, [field]: value };
    setBrandingForm(next);
    previewBranding({ [field]: value });
  };

  const saveBranding = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.patch('/tenant/branding', brandingForm);
      updateBrandingState(res.data.data);
      setNotice('White-label branding saved and applied across this workspace.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.patch('/tenant/settings', {
        ...settingsForm,
        notifyOnLimitPercent: Number(settingsForm.notifyOnLimitPercent),
      });
      updateBrandingState(res.data.data.branding);
      setNotice('Tenant workspace settings saved.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const updateTenantStatus = async (id, status) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/tenant/platform/tenants/${id}/status`, { status });
      setPlatformTenants((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
      setNotice(`Tenant status updated to ${status}.`);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingScreen message="Loading tenant settings..." />;

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Tenant Settings</h1>
          <p className="muted-text">Configure white-label branding, registration, and usage alerts.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="tab-row tab-row-inline">
        <button
          type="button"
          className={`tab-btn ${tab === 'branding' ? 'tab-btn-active' : ''}`}
          onClick={() => setTab('branding')}
        >
          <Palette size={15} /> Branding
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'general' ? 'tab-btn-active' : ''}`}
          onClick={() => setTab('general')}
        >
          <Building2 size={15} /> Workspace
        </button>
        {isPlatformAdmin && (
          <button
            type="button"
            className={`tab-btn ${tab === 'platform' ? 'tab-btn-active' : ''}`}
            onClick={() => setTab('platform')}
          >
            <Globe size={15} /> Platform Tenants
          </button>
        )}
      </div>

      {tab === 'branding' && (
        <article className="card">
          <div className="branding-preview">
            <BrandLogo logo={brandingForm.logo} companyName={brandingForm.companyName} size={48} />
            <div>
              <h3>{brandingForm.companyName || 'Company Name'}</h3>
              <p className="muted-text text-sm">Live white-label preview</p>
            </div>
          </div>

          <form onSubmit={saveBranding} className="modal-form">
            <div className="grid-2-col">
              <div className="form-group">
                <label>Company Name</label>
                <input
                  disabled={!canUpdate}
                  value={brandingForm.companyName}
                  onChange={(e) => handleBrandingChange('companyName', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Logo URL (optional)</label>
                <input
                  disabled={!canUpdate}
                  placeholder="https://example.com/logo.png"
                  value={brandingForm.logo}
                  onChange={(e) => handleBrandingChange('logo', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Primary Color</label>
                <div className="color-input-row">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={brandingForm.primaryColor}
                    onChange={(e) => handleBrandingChange('primaryColor', e.target.value)}
                  />
                  <input
                    disabled={!canUpdate}
                    value={brandingForm.primaryColor}
                    onChange={(e) => handleBrandingChange('primaryColor', e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Secondary Color</label>
                <div className="color-input-row">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={brandingForm.secondaryColor}
                    onChange={(e) => handleBrandingChange('secondaryColor', e.target.value)}
                  />
                  <input
                    disabled={!canUpdate}
                    value={brandingForm.secondaryColor}
                    onChange={(e) => handleBrandingChange('secondaryColor', e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Background Color</label>
                <div className="color-input-row">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={brandingForm.backgroundColor}
                    onChange={(e) => handleBrandingChange('backgroundColor', e.target.value)}
                  />
                  <input
                    disabled={!canUpdate}
                    value={brandingForm.backgroundColor}
                    onChange={(e) => handleBrandingChange('backgroundColor', e.target.value)}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Text Color</label>
                <div className="color-input-row">
                  <input
                    type="color"
                    disabled={!canUpdate}
                    value={brandingForm.textColor}
                    onChange={(e) => handleBrandingChange('textColor', e.target.value)}
                  />
                  <input
                    disabled={!canUpdate}
                    value={brandingForm.textColor}
                    onChange={(e) => handleBrandingChange('textColor', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {canUpdate && (
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Branding'}
                </button>
              </div>
            )}
          </form>
        </article>
      )}

      {tab === 'general' && (
        <article className="card">
          <form onSubmit={saveSettings} className="modal-form">
            <div className="grid-2-col">
              <div className="form-group">
                <label>Company Name</label>
                <input
                  disabled={!canUpdate}
                  value={settingsForm.companyName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Support Email</label>
                <input
                  type="email"
                  disabled={!canUpdate}
                  value={settingsForm.supportEmail}
                  onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Default Role for New Users</label>
                <input
                  disabled={!canUpdate}
                  value={settingsForm.defaultRoleName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, defaultRoleName: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Usage Alert Threshold (%)</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  disabled={!canUpdate}
                  value={settingsForm.notifyOnLimitPercent}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, notifyOnLimitPercent: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="checkbox-stack">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  disabled={!canUpdate}
                  checked={settingsForm.allowSelfRegistration}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, allowSelfRegistration: e.target.checked })
                  }
                />
                <span>Allow self-registration on tenant login page</span>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  disabled={!canUpdate}
                  checked={settingsForm.usageTrackingEnabled}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, usageTrackingEnabled: e.target.checked })
                  }
                />
                <span>Enable API usage tracking for metered billing</span>
              </label>
            </div>

            {canUpdate && (
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            )}
          </form>
        </article>
      )}

      {tab === 'platform' && isPlatformAdmin && (
        <article className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Subdomain</th>
                  <th>Database</th>
                  <th>Plan</th>
                  <th>Status</th>
                  {canManagePlatform && <th className="text-right">Action</th>}
                </tr>
              </thead>
              <tbody>
                {platformTenants.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.companyName}</strong>
                    </td>
                    <td>
                      <code>{t.subdomain}</code>
                    </td>
                    <td>
                      <code>{t.databaseName}</code>
                    </td>
                    <td>{(t.subscription?.planId || 'starter').toUpperCase()}</td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                    {canManagePlatform && (
                      <td className="text-right">
                        <select
                          value={t.status}
                          onChange={(e) => updateTenantStatus(t.id, e.target.value)}
                        >
                          <option value="active">active</option>
                          <option value="inactive">inactive</option>
                          <option value="suspended">suspended</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  );
}

export default SettingsPage;
