import React, { useState } from 'react';
import { Shield, KeyRound, User } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';

function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    jobTitle: user?.jobTitle || '',
    avatarUrl: user?.avatarUrl || '',
  });
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.patch('/auth/me', profileForm);
      await refreshProfile();
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/auth/change-password', pwdForm);
      setPwdForm({ currentPassword: '', newPassword: '' });
      setNotice(res.data.message);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>My Profile</h1>
          <p className="muted-text">Manage your account details, password, and inspect assigned permissions.</p>
        </div>
        <StatusBadge status={user?.status} />
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <section className="grid-2-col">
        <article className="card">
          <div className="card-header">
            <div className="role-title-row">
              <User size={18} className="icon-primary" />
              <h3>Account Details</h3>
            </div>
          </div>
          <form onSubmit={handleProfileSave} className="modal-form">
            <div className="form-group">
              <label>Email</label>
              <input value={user?.email || ''} disabled />
            </div>
            <div className="form-group">
              <label>Full Name</label>
              <input
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Job Title</label>
              <input
                value={profileForm.jobTitle}
                onChange={(e) => setProfileForm({ ...profileForm, jobTitle: e.target.value })}
              />
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                Update Profile
              </button>
            </div>
          </form>
        </article>

        <article className="card">
          <div className="card-header">
            <div className="role-title-row">
              <KeyRound size={18} className="icon-primary" />
              <h3>Change Password</h3>
            </div>
          </div>
          <form onSubmit={handlePasswordChange} className="modal-form">
            <div className="form-group">
              <label>Current Password</label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>New Password</label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Min 8 chars, upper, lower & number"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              />
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                Change Password
              </button>
            </div>
          </form>
        </article>
      </section>

      <article className="card">
        <div className="card-header">
          <div className="role-title-row">
            <Shield size={18} className="icon-primary" />
            <h3>Role & Active Permissions</h3>
          </div>
          <span className="role-chip">{user?.role?.roleName}</span>
        </div>
        <div className="chip-grid">
          {(user?.permissions || []).map((perm) => (
            <code key={perm} className="perm-chip">
              {perm}
            </code>
          ))}
        </div>
      </article>
    </div>
  );
}

export default ProfilePage;
