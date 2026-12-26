import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { extractErrorMessage } from '../services/api';
import { detectTenantSubdomain } from '../utils/tenant';

const TenantThemeContext = createContext(null);

const DEFAULT_BRANDING = {
  companyName: 'TenantOS',
  logo: '',
  primaryColor: '#2563EB',
  secondaryColor: '#1E40AF',
  backgroundColor: '#F8FAFC',
  textColor: '#0F172A',
};

const hexToRgbTuple = (hex) => {
  const clean = String(hex || '').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return '37, 99, 235';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
};

const applyCssTheme = (branding) => {
  const root = document.documentElement;
  const primary = branding.primaryColor || DEFAULT_BRANDING.primaryColor;
  const secondary = branding.secondaryColor || DEFAULT_BRANDING.secondaryColor;
  const background = branding.backgroundColor || DEFAULT_BRANDING.backgroundColor;
  const text = branding.textColor || DEFAULT_BRANDING.textColor;

  root.style.setProperty('--primary-color', primary);
  root.style.setProperty('--secondary-color', secondary);
  root.style.setProperty('--background-color', background);
  root.style.setProperty('--text-color', text);
  root.style.setProperty('--primary-rgb', hexToRgbTuple(primary));
  root.style.setProperty('--primary-soft', `rgba(${hexToRgbTuple(primary)}, 0.1)`);
  root.style.setProperty('--primary-soft-border', `rgba(${hexToRgbTuple(primary)}, 0.25)`);

  document.title = `${branding.companyName || 'TenantOS'} — TenantOS`;
};

export const TenantThemeProvider = ({ children }) => {
  const [tenantInfo] = useState(() => detectTenantSubdomain());
  const [tenant, setTenant] = useState(null);
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadTenant = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (!tenantInfo.subdomain) {
      applyCssTheme(DEFAULT_BRANDING);
      setTenant(null);
      setError({
        code: tenantInfo.invalidNested ? 'INVALID_SUBDOMAIN' : 'TENANT_SUBDOMAIN_REQUIRED',
        message: tenantInfo.invalidNested
          ? 'Invalid nested subdomain format detected.'
          : 'Open a company subdomain (e.g. abc.127.0.0.1.nip.io:5173 or xyz.127.0.0.1.nip.io:5173) to access its isolated TenantOS workspace.',
      });
      setLoading(false);
      return;
    }

    try {
      const [meRes, brandingRes] = await Promise.all([
        api.get('/tenant/me'),
        api.get('/tenant/branding'),
      ]);

      const fetchedTenant = meRes.data.data.tenant;
      const fetchedBranding = { ...DEFAULT_BRANDING, ...brandingRes.data.data };

      setTenant(fetchedTenant);
      setBranding(fetchedBranding);
      applyCssTheme(fetchedBranding);
    } catch (err) {
      applyCssTheme(DEFAULT_BRANDING);
      setTenant(null);
      setError({
        code: err?.response?.data?.error?.code || 'TENANT_LOAD_FAILED',
        status: err?.response?.status || 500,
        message: extractErrorMessage(err, 'Unable to resolve tenant workspace.'),
      });
    } finally {
      setLoading(false);
    }
  }, [tenantInfo.invalidNested, tenantInfo.subdomain]);

  useEffect(() => {
    loadTenant();
  }, [loadTenant]);

  const updateBrandingState = useCallback((nextBranding) => {
    const merged = { ...DEFAULT_BRANDING, ...nextBranding };
    setBranding(merged);
    setTenant((prev) =>
      prev ? { ...prev, companyName: merged.companyName || prev.companyName, branding: merged } : prev
    );
    applyCssTheme(merged);
  }, []);

  const previewBranding = useCallback((partialBranding) => {
    setBranding((prev) => {
      const merged = { ...prev, ...partialBranding };
      applyCssTheme(merged);
      return merged;
    });
  }, []);

  return (
    <TenantThemeContext.Provider
      value={{
        subdomain: tenantInfo.subdomain,
        hostname: tenantInfo.hostname,
        tenant,
        branding,
        loading,
        error,
        refreshTenant: loadTenant,
        updateBrandingState,
        previewBranding,
      }}
    >
      {children}
    </TenantThemeContext.Provider>
  );
};

export const useTenantTheme = () => {
  const ctx = useContext(TenantThemeContext);
  if (!ctx) {
    throw new Error('useTenantTheme must be used inside TenantThemeProvider');
  }
  return ctx;
};
