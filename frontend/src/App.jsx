import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { TenantThemeProvider, useTenantTheme } from './context/TenantThemeContext';
import { AuthProvider } from './context/AuthContext';
import LoadingScreen from './components/LoadingScreen';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import TenantError from './pages/TenantError';
import NotFound from './pages/NotFound';
import Login from './pages/Auth/Login';
import Register from './pages/Auth/Register';
import ForgotPassword from './pages/Auth/ForgotPassword';
import DashboardHome from './pages/Dashboard/DashboardHome';
import EmployeesPage from './pages/Resources/EmployeesPage';
import DocumentsPage from './pages/Resources/DocumentsPage';
import UsersPage from './pages/Users/UsersPage';
import RolesPage from './pages/Roles/RolesPage';
import UsagePage from './pages/Billing/UsagePage';
import BillingPage from './pages/Billing/BillingPage';
import SettingsPage from './pages/Settings/SettingsPage';
import ProfilePage from './pages/Settings/ProfilePage';

function TenantRoutes() {
  const { loading, error } = useTenantTheme();

  if (loading) {
    return <LoadingScreen message="Resolving tenant workspace & branding..." />;
  }

  if (error) {
    return <TenantError />;
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute permission="reports:read">
              <DashboardHome />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employees"
          element={
            <ProtectedRoute permission="users:read">
              <EmployeesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents"
          element={
            <ProtectedRoute permission="reports:read">
              <DocumentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedRoute permission="users:read">
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/roles"
          element={
            <ProtectedRoute permission="roles:read">
              <RolesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/usage"
          element={
            <ProtectedRoute permission="usage:read">
              <UsagePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/billing"
          element={
            <ProtectedRoute permission="billing:read">
              <BillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute permission="settings:read">
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function App() {
  return (
    <TenantThemeProvider>
      <AuthProvider>
        <TenantRoutes />
      </AuthProvider>
    </TenantThemeProvider>
  );
}

export default App;
