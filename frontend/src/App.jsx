import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, homePathFor } from './context/AuthContext.jsx';
import IdleLogout from './components/IdleLogout.jsx';
import { initFontSize } from './fontSize.js';
import { api } from './api/client.js';
import ProtectedRoute from './router/ProtectedRoute.jsx';
import AdminLayout from './layout/AdminLayout.jsx';
import MemberLayout from './layout/MemberLayout.jsx';
import Login from './pages/login.jsx';
import logo from './assets/village-removebg-preview.png';

// The desktop app and the website are both served over http(s) by the
// backend, so normal URLs work everywhere.
const Router = BrowserRouter;

// Pages load on demand so the first screen appears quickly.
const Setup = lazy(() => import('./pages/setup.jsx'));
const ChangePassword = lazy(() => import('./pages/change-password.jsx'));
const ForgotPassword = lazy(() => import('./pages/forgot-password.jsx'));
const ResetPassword = lazy(() => import('./pages/reset-password.jsx'));

const Dashboard = lazy(() => import('./pages/dashboard.jsx'));
const TreasurerDashboard = lazy(() => import('./pages/TreasurerDashboard.jsx'));
const SessionCreate = lazy(() => import('./pages/session-create.jsx'));
const SessionManageList = lazy(() => import('./pages/session-manage-list.jsx'));
const SessionManage = lazy(() => import('./pages/session-manage.jsx'));
const AttendanceLive = lazy(() => import('./pages/attendance-live.jsx'));
const AttendanceLiveLauncher = lazy(() => import('./pages/attendance-live-launcher.jsx'));
const MembersList = lazy(() => import('./pages/members-list.jsx'));
const MemberManage = lazy(() => import('./pages/member-manage.jsx'));
const MemberProfile = lazy(() => import('./pages/member-profile.jsx'));
const QrViewer = lazy(() => import('./pages/qr-viewer.jsx'));
const Penalties = lazy(() => import('./pages/penalties.jsx'));
const Contributions = lazy(() => import('./pages/contributions.jsx'));
const Reports = lazy(() => import('./pages/reports.jsx'));
const Analytics = lazy(() => import('./pages/analytics.jsx'));
const Calendar = lazy(() => import('./pages/calendar.jsx'));
const AuditLog = lazy(() => import('./pages/audit-log.jsx'));
const Archive = lazy(() => import('./pages/archive.jsx'));
const Settings = lazy(() => import('./pages/settings.jsx'));
const Users = lazy(() => import('./pages/users.jsx'));
const About = lazy(() => import('./pages/about.jsx'));
const Messenger = lazy(() => import('./pages/messenger.jsx'));

const MemberHome = lazy(() => import('./pages/member-portal/dashboard.jsx'));
const MyAttendance = lazy(() => import('./pages/member-portal/my-attendance.jsx'));
const MyPenalties = lazy(() => import('./pages/member-portal/my-penalties.jsx'));
const MyQr = lazy(() => import('./pages/member-portal/my-qr.jsx'));
const MyCalendar = lazy(() => import('./pages/member-portal/my-calendar.jsx'));
const MyPayments = lazy(() => import('./pages/member-portal/my-payments.jsx'));

// Full-screen branded loading indicator shown while auth initializes.
const Loading = () => (
  <div className="loading-overlay">
    <img src={logo} alt="IVVHOA" className="loading-logo" />
    <div className="loading-title">IVVHOA AttendTrack</div>
    <div className="loading-spinner" />
  </div>
);

// Treasurers get a dashboard focused on collections.
function DashboardRoute() {
  const { user } = useAuth();
  return user?.role === 'treasurer' ? <TreasurerDashboard /> : <Dashboard />;
}

// Already signed in? Skip the login form.
function LoginRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    return <Navigate to={location.state?.from?.pathname ?? homePathFor(user)} replace />;
  }
  return <Login />;
}

function ChangePasswordRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return <ChangePassword />;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return <Navigate to={homePathFor(user)} replace />;
}

const officer = (roles, el) => <ProtectedRoute roles={roles}>{el}</ProtectedRoute>;

export default function App() {
  useEffect(() => {
    initFontSize(api);
  }, []);

  return (
    <Router>
      <AuthProvider>
        <IdleLogout />
        <Suspense fallback={<Loading />}>
          <Routes>
            {/* Public */}
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/setup" element={<Setup />} />
            <Route path="/change-password" element={<ChangePasswordRoute />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Officers: admin (president), secretary, treasurer */}
            <Route element={<ProtectedRoute roles={['admin', 'secretary', 'treasurer']}><AdminLayout /></ProtectedRoute>}>
              <Route path="/dashboard" element={<DashboardRoute />} />
              <Route path="/sessions" element={<SessionManageList />} />
              <Route path="/live" element={officer(['admin', 'secretary'], <AttendanceLiveLauncher />)} />
              <Route path="/sessions/create" element={officer(['admin', 'secretary'], <SessionCreate />)} />
              <Route path="/sessions/:id/manage" element={officer(['admin', 'secretary'], <SessionManage />)} />
              <Route path="/sessions/:id/live" element={officer(['admin', 'secretary'], <AttendanceLive />)} />
              <Route path="/members" element={<MembersList />} />
              <Route path="/members/new" element={officer(['admin'], <MemberManage />)} />
              <Route path="/members/:id/edit" element={officer(['admin'], <MemberManage />)} />
              <Route path="/members/:id/profile" element={<MemberProfile />} />
              <Route path="/qr-viewer" element={officer(['admin', 'secretary'], <QrViewer />)} />
              <Route path="/penalties" element={officer(['admin', 'treasurer', 'secretary'], <Penalties />)} />
              <Route path="/contributions" element={officer(['admin', 'treasurer', 'secretary'], <Contributions />)} />
              <Route path="/reports" element={officer(['admin', 'treasurer', 'secretary'], <Reports />)} />
              <Route path="/analytics" element={officer(['admin', 'treasurer', 'secretary'], <Analytics />)} />
              <Route path="/calendar" element={officer(['admin', 'secretary'], <Calendar />)} />
              <Route path="/audit-log" element={officer(['admin', 'secretary'], <AuditLog />)} />
              <Route path="/archive" element={officer(['admin', 'secretary', 'treasurer'], <Archive />)} />
              {/* Everyone can change the font size; the other cards are admin-only. */}
              <Route path="/settings" element={<Settings />} />
              <Route path="/users" element={officer(['admin'], <Users />)} />
              <Route path="/messages" element={<Messenger />} />
              <Route path="/about" element={<About />} />
            </Route>

            {/* Member portal */}
            <Route element={<ProtectedRoute roles={['member']}><MemberLayout /></ProtectedRoute>}>
              <Route path="/my-home" element={<MemberHome />} />
              <Route path="/my-messages" element={<Messenger />} />
              <Route path="/my-attendance" element={<MyAttendance />} />
              <Route path="/my-penalties" element={<MyPenalties />} />
              <Route path="/my-qr" element={<MyQr />} />
              <Route path="/my-calendar" element={<MyCalendar />} />
              <Route path="/my-payments" element={<MyPayments />} />
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </Router>
  );
}
