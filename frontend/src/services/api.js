import axios from 'axios';
import { detectTenantSubdomain, getApiBaseUrl } from '../utils/tenant';

let accessTokenRef = null;
let refreshPromise = null;
let onAuthFailureCallback = null;

export const setAccessToken = (token) => {
  accessTokenRef = token || null;
  if (token) {
    sessionStorage.setItem('tenantos_access_token', token);
  } else {
    sessionStorage.removeItem('tenantos_access_token');
  }
};

export const getAccessToken = () =>
  accessTokenRef || sessionStorage.getItem('tenantos_access_token') || null;

export const setAuthFailureHandler = (handler) => {
  onAuthFailureCallback = handler;
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Attach dynamic tenant header (only used by backend on bare localhost) + Bearer token
api.interceptors.request.use((config) => {
  const { subdomain, source } = detectTenantSubdomain();
  if (subdomain && (source === 'query' || source === 'session' || source === 'hostname')) {
    config.headers['X-Tenant-Subdomain'] = subdomain;
  }

  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Silent refresh-token retry on expired access tokens
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.error?.code;

    const isAuthRoute =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (
      status === 401 &&
      !originalRequest?._retry &&
      !isAuthRoute &&
      (errorCode === 'TOKEN_EXPIRED' || errorCode === 'UNAUTHORIZED')
    ) {
      const storedRefresh = sessionStorage.getItem('tenantos_refresh_token');
      if (!storedRefresh && !document.cookie) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post('/auth/refresh', { refreshToken: storedRefresh || undefined })
            .then((res) => {
              const { accessToken, refreshToken } = res.data.data;
              setAccessToken(accessToken);
              if (refreshToken) {
                sessionStorage.setItem('tenantos_refresh_token', refreshToken);
              }
              return accessToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        setAccessToken(null);
        sessionStorage.removeItem('tenantos_refresh_token');
        if (onAuthFailureCallback) {
          onAuthFailureCallback();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export const extractErrorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback;

export default api;
