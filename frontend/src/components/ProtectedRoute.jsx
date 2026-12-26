import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LoadingScreen from './LoadingScreen';

function ProtectedRoute({ children, permission = null }) {
  const { isAuthenticated, loading, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen message="Verifying workspace session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="forbidden-card">
        <ShieldAlert size={40} className="icon-danger" />
        <h2>Access Restricted</h2>
        <p className="muted-text">
          Your role does not include the required permission (<code>{permission}</code>) to view
          this module.
        </p>
      </div>
    );
  }

  return children;
}

export default ProtectedRoute;
