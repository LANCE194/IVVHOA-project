import React from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// Electron loads via file://, which BrowserRouter can't handle for
// client-side routes. Use HashRouter when running inside Electron,
// BrowserRouter everywhere else (normal web deploy).
const Router = window.electronAPI ? HashRouter : BrowserRouter;
import { useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { initFontSize } from './fontSize.js';
import { api } from './api/client.js';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './router/ProtectedRoute.jsx';
import AdminLayout from './layout/AdminLayout.jsx';

// Public pages
import Login from './pages/login.jsx';
import ForgotPassword from './pages/forgot-password.jsx';
import ResetPassword from './pages/reset-password.jsx';
import logo from './assets/village-removebg-preview.png';

// Admin / Secretary pages
import Dashboard from './pages/dashboard.jsx';
import TreasurerDashboard from './pages/TreasurerDashboard.jsx';
import SessionCreate from './pages/session-create.jsx';
import SessionManageList from './pages/session-manage-list.jsx';
import SessionManage from './pages/session-manage.jsx';
import AttendanceLive from './pages/attendance-live.jsx';
import AttendanceLiveLauncher from './pages/attendance-live-launcher.jsx';
import MembersList from './pages/members-list.jsx';
import MemberManage from './pages/member-manage.jsx';
import MemberProfile from './pages/member-profile.jsx';
import QrViewer from './pages/qr-viewer.jsx';
import Penalties from './pages/penalties.jsx';
import Contributions from './pages/contributions.jsx';
import Reports from './pages/reports.jsx';
import Analytics from './pages/analytics.jsx';
import Calendar from './pages/calendar.jsx';
import AuditLog from './pages/audit-log.jsx';
import Archive from './pages/archive.jsx';
import Settings from './pages/settings.jsx';
import About from './pages/about.jsx';


// Full-screen branded loading indicator shown while auth initializes
function LoadingScreen() {
  return (
    <div className="loading-overlay">
      <img src={logo} alt="IVVHOA" className="loading-logo" />
      <div className="loading-title">IVVHOA AttendTrack</div>
      <div className="loading-spinner" />
    </div>
  );
}

// If someone who's already logged in hits /login, bounce them onward
// instead of showing the form again.
function LoginRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (user) {
    const dest = location.state?.from?.pathname
      ?? '/dashboard';
    return <Navigate to={dest} replace />;
  }
  return <Login />;
}

// Dashboard wrapper that renders the appropriate dashboard based on user role
function DashboardRoute() {
  const { user } = useAuth();
  if (user?.role === 'treasurer') {
    return <TreasurerDashboard />;
  }
  return <Dashboard />;
}

export default function App() {
  useEffect(() => {
    initFontSize(api);
  }, []);

  return (
    <Router>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Admin + Secretary + Treasurer Hub (Collapsible Sidebar + Top Breadcrumb Bar) */}
          <Route
            element={
              <ProtectedRoute roles={['admin', 'secretary', 'treasurer']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardRoute />} />
            <Route path="/sessions" element={<SessionManageList />} />
            <Route path="/live" element={<ProtectedRoute roles={['admin', 'secretary']}><AttendanceLiveLauncher /></ProtectedRoute>} />
            <Route path="/sessions/create" element={<ProtectedRoute roles={['admin', 'secretary']}><SessionCreate /></ProtectedRoute>} />
            <Route path="/sessions/:id/manage" element={<ProtectedRoute roles={['admin', 'secretary']}><SessionManage /></ProtectedRoute>} />
            <Route path="/sessions/:id/live" element={<ProtectedRoute roles={['admin', 'secretary']}><AttendanceLive /></ProtectedRoute>} />
            <Route path="/members" element={<MembersList />} />
            <Route path="/members/new" element={<ProtectedRoute roles={['admin']}><MemberManage /></ProtectedRoute>} />
            <Route path="/members/:id/edit" element={<ProtectedRoute roles={['admin']}><MemberManage /></ProtectedRoute>} />
            <Route path="/members/:id/profile" element={<MemberProfile />} />
            <Route path="/qr-viewer" element={<ProtectedRoute roles={['admin', 'secretary']}><QrViewer /></ProtectedRoute>} />
            <Route path="/penalties" element={<ProtectedRoute roles={['admin', 'treasurer', 'secretary']}><Penalties /></ProtectedRoute>} />
            <Route path="/contributions" element={<ProtectedRoute roles={['admin', 'treasurer', 'secretary']}><Contributions /></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute roles={['admin', 'treasurer', 'secretary']}><Reports /></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute roles={['admin', 'treasurer', 'secretary']}><Analytics /></ProtectedRoute>} />
            <Route path="/calendar" element={<ProtectedRoute roles={['admin', 'secretary']}><Calendar /></ProtectedRoute>} />
            <Route path="/audit-log" element={<ProtectedRoute roles={['admin', 'secretary']}><AuditLog /></ProtectedRoute>} />
            <Route path="/archive" element={<ProtectedRoute roles={['admin', 'secretary', 'treasurer']}><Archive /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute roles={['admin', 'secretary', 'treasurer']}><Settings /></ProtectedRoute>} />
            <Route path="/about" element={<About />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}