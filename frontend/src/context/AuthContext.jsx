import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, {
  getAccessToken,
  setAccessToken,
  setAuthFailureHandler,
} from '../services/api';
import { useTenantTheme } from './TenantThemeContext';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const { tenant, loading: tenantLoading } = useTenantTheme();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    sessionStorage.removeItem('tenantos_refresh_token');
    setUser(null);
  }, []);

  useEffect(() => {
    setAuthFailureHandler(clearSession);
  }, [clearSession]);

  const hydrateUser = useCallback(async () => {
    if (!tenant) {
      setUser(null);
      setLoading(false);
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [tenant, clearSession]);

  useEffect(() => {
    if (!tenantLoading) {
      hydrateUser();
    }
  }, [tenantLoading, hydrateUser]);

  const login = useCallback(async ({ email, password, rememberMe }) => {
    const res = await api.post('/auth/login', { email, password, rememberMe });
    const { user: nextUser, accessToken, refreshToken } = res.data.data;
    setAccessToken(accessToken);
    if (refreshToken) {
      sessionStorage.setItem('tenantos_refresh_token', refreshToken);
    }
    setUser(nextUser);
    return nextUser;
  }, []);

  const register = useCallback(async ({ name, email, password, jobTitle }) => {
    const res = await api.post('/auth/register', { name, email, password, jobTitle });
    const { user: nextUser, accessToken, refreshToken } = res.data.data;
    setAccessToken(accessToken);
    if (refreshToken) {
      sessionStorage.setItem('tenantos_refresh_token', refreshToken);
    }
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = sessionStorage.getItem('tenantos_refresh_token');
      await api.post('/auth/logout', { refreshToken: refreshToken || undefined });
    } catch {
      // Ignore network errors on logout and always clear client session
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.data.user);
    return res.data.data.user;
  }, []);

  const permissions = new Set(user?.permissions || []);
  const hasPermission = useCallback((perm) => permissions.has(perm), [user]);
  const hasAnyPermission = useCallback(
    (list = []) => list.some((perm) => permissions.has(perm)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: tenantLoading || loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshProfile,
        hasPermission,
        hasAnyPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
