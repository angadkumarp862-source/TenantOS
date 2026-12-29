import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Database,
  Building2,
} from 'lucide-react';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { buildTenantUrl } from '../../utils/tenant';
import BrandLogo from '../../components/BrandLogo';

const INDUSTRY_COPY = {
  abc: {
    badge: 'FinTech & Payroll SaaS',
    tagline: 'Smart finance, automated payroll & audit compliance inside an isolated tenant vault.',
  },
  xyz: {
    badge: 'AI Cloud & MLOps Platform',
    tagline: 'High-scale GPU inference, multi-region Kubernetes & enterprise AI pipelines.',
  },
};

function Login() {
  const { branding, subdomain, tenant } = useTenantTheme();
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    const target = location.state?.from?.pathname || '/dashboard';
    return <Navigate to={target} replace />;
  }

  const industry = INDUSTRY_COPY[subdomain] || {
    badge: 'Enterprise SaaS Workspace',
    tagline: 'Dedicated, isolated multi-tenant workspace powered by TenantOS.',
  };

  const fillDemo = (rolePrefix, demoPassword) => {
    setEmail(`${rolePrefix}@${subdomain}.tenantos.local`);
    setPassword(demoPassword);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password, rememberMe });
      const target = location.state?.from?.pathname || '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <div className="auth-container">
        <section className="auth-brand-panel">
          <div className="auth-brand-top">
            <span className="auth-platform-tag">
              <ShieldCheck size={14} /> {industry.badge}
            </span>
          </div>

          <div className="auth-brand-hero">
            <BrandLogo logo={branding.logo} companyName={branding.companyName} size={62} />
            <h2>{branding.companyName}</h2>
            <p>{industry.tagline}</p>
            <div className="auth-db-badge">
              <Database size={14} />
              <span>Dedicated MongoDB:</span>
              <code>tenant_{subdomain?.replace(/-/g, '_')}</code>
            </div>
          </div>

          <div>
            <div className="auth-switch-label">
              <Building2 size={13} /> Switch Tenant Demo
            </div>
            <div className="auth-switcher-row">
              <a
                href={buildTenantUrl('abc', '/login')}
                className={`auth-switch-btn ${subdomain === 'abc' ? 'auth-switch-active' : ''}`}
              >
                <span className="color-dot" style={{ backgroundColor: '#2563EB' }} />
                ABC Corp
              </a>
              <a
                href={buildTenantUrl('xyz', '/login')}
                className={`auth-switch-btn ${subdomain === 'xyz' ? 'auth-switch-active' : ''}`}
              >
                <span className="color-dot" style={{ backgroundColor: '#7C3AED' }} />
                XYZ Tech
              </a>
            </div>
            <div className="auth-brand-meta">
              <div>
                <span>Subdomain</span>
                <strong>{subdomain}.tenantos</strong>
              </div>
              <div>
                <span>Subscription</span>
                <strong>{(tenant?.subscription?.planId || 'starter').toUpperCase()}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="auth-form-panel">
          <div className="auth-form-header">
            <div className="auth-mobile-logo">
              <BrandLogo logo={branding.logo} companyName={branding.companyName} size={42} />
            </div>
            <h1>Sign in to {branding.companyName}</h1>
            <p className="muted-text">Choose a role below or enter your workspace credentials.</p>
          </div>

          {/* Quick 1-click role selector for live demo */}
          <div className="demo-role-strip">
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillDemo('superadmin', 'ChangeMe!Super123')}
            >
              Super Admin
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillDemo('admin', 'ChangeMe!Admin123')}
            >
              Tenant Admin
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillDemo('manager', 'ChangeMe!Manager123')}
            >
              Manager
            </button>
            <button
              type="button"
              className="demo-pill"
              onClick={() => fillDemo('viewer', 'ChangeMe!Viewer123')}
            >
              Viewer
            </button>
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <div className="input-icon-wrap">
                <Mail size={16} className="input-icon" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={`admin@${subdomain || 'company'}.tenantos.local`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="input-icon-wrap">
                <Lock size={16} className="input-icon" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="input-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="auth-options">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <Link to="/forgot-password" className="text-link">
                Forgot password?
              </Link>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner spinner-sm" /> Signing in...
                </>
              ) : (
                <>
                  Sign In to {branding.companyName} <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {tenant?.settings?.allowSelfRegistration !== false && (
            <p className="auth-footer-note">
              Don&apos;t have an account yet?{' '}
              <Link to="/register" className="text-link">
                Create account
              </Link>
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

export default Login;
