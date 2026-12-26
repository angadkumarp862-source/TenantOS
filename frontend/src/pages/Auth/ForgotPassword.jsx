import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mail, Lock, KeyRound } from 'lucide-react';
import api, { extractErrorMessage } from '../../services/api';
import { useTenantTheme } from '../../context/TenantThemeContext';
import BrandLogo from '../../components/BrandLogo';

function ForgotPassword() {
  const { branding } = useTenantTheme();
  const [params] = useSearchParams();
  const initialToken = params.get('token') || '';

  const [mode, setMode] = useState(initialToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setDevToken('');
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
      if (res.data.data?.devResetToken) {
        setDevToken(res.data.data.devResetToken);
        setToken(res.data.data.devResetToken);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const res = await api.post('/auth/reset-password', { token, password });
      setMessage(res.data.message);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-single-card">
        <div className="auth-form-header">
          <BrandLogo logo={branding.logo} companyName={branding.companyName} size={44} />
          <h1>{mode === 'request' ? 'Forgot Password' : 'Reset Password'}</h1>
          <p className="muted-text">
            {mode === 'request'
              ? 'Request a password reset token for your workspace account.'
              : 'Enter your reset token and choose a strong new password.'}
          </p>
        </div>

        <div className="tab-row">
          <button
            type="button"
            className={`tab-btn ${mode === 'request' ? 'tab-btn-active' : ''}`}
            onClick={() => setMode('request')}
          >
            Request Token
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'reset' ? 'tab-btn-active' : ''}`}
            onClick={() => setMode('reset')}
          >
            Reset Password
          </button>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}
        {devToken && (
          <div className="alert alert-info">
            <strong>Dev Reset Token:</strong> <code className="break-all">{devToken}</code>
            <div className="text-sm">Switch to &ldquo;Reset Password&rdquo; to apply it.</div>
          </div>
        )}

        {mode === 'request' ? (
          <form onSubmit={handleRequest} className="auth-form">
            <div className="form-group">
              <label htmlFor="reset-email">Email Address</label>
              <div className="input-icon-wrap">
                <Mail size={16} className="input-icon" />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Requesting...' : 'Send Reset Token'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="auth-form">
            <div className="form-group">
              <label htmlFor="reset-token">Reset Token</label>
              <div className="input-icon-wrap">
                <KeyRound size={16} className="input-icon" />
                <input
                  id="reset-token"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token"
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="new-password">New Password</label>
              <div className="input-icon-wrap">
                <Lock size={16} className="input-icon" />
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Resetting...' : 'Reset Password'}
            </button>
          </form>
        )}

        <p className="auth-footer-note">
          <Link to="/login" className="text-link">
            Back to Sign In
          </Link>
        </p>
      </section>
    </main>
  );
}

export default ForgotPassword;
