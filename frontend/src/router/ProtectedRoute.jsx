import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Wrap any route element with this to require login.
 *
 * <Route path="/my-attendance" element={
 *   <ProtectedRoute><MyAttendance /></ProtectedRoute>
 * } />
 *
 * Pass `roles` to also restrict by role, e.g. roles={['admin']}.
 */
export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div style={{ padding: 24 }}>Loading…</div>;
  }

  if (!user) {
    // Send them to login, remembering where they were headed
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to='/dashboard' replace />;
  }

  return children;
}