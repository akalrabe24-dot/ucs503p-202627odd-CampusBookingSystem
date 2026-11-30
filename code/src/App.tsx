import { HashRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortalLayout } from './design/PortalLayout';
import { useEffect } from 'react';
import { ServiceSignIn } from './design/ServiceSignIn';
import { CampusOverview } from './design/CampusOverview';
import { BookResourcePage } from './pages/BookResourcePage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { InChargeDashboard } from './pages/InChargeDashboard';
import { AccountAdministration, LocationAdministration } from './pages/AdminRecords';
import { AdminDashboard } from './pages/AdminDashboard';
import { SpaceAvailability } from './design/SpaceAvailability';
import { NotificationsPage } from './pages/NotificationsPage';
import type { UserRole } from './types';

function ProjectRedirect() {
  const { hash } = useLocation();
  const href = import.meta.env.BASE_URL + 'project.html' + hash;
  useEffect(() => { window.location.replace(href); }, [href]);
  return <a href={href}>Open the Campus Reserve project page</a>;
}

function Home() {
  const { user, loading, isAuthenticated } = useAuth();
  if (loading) return <p role="status">Loading your account…</p>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}/dashboard`} replace />;
}

function RequireRole({ roles }: { roles?: UserRole[] }) {
  const { user, loading, isAuthenticated } = useAuth();
  if (loading) return <p role="status">Loading your account…</p>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function App() {
  return <AuthProvider><HashRouter><Routes>
    <Route path="/documentation" element={<ProjectRedirect />} />
    <Route path="/login" element={<ServiceSignIn />} />
    <Route element={<RequireRole />}>
      <Route element={<PortalLayout />}>
        <Route path="/availability" element={<SpaceAvailability />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/student/notifications" element={<Navigate to="/notifications" replace />} />
        <Route element={<RequireRole roles={['student']} />}>
          <Route path="/student/dashboard" element={<CampusOverview />} />
          <Route path="/student/book" element={<BookResourcePage />} />
          <Route path="/student/bookings" element={<MyBookingsPage />} />
        </Route>
        <Route element={<RequireRole roles={['incharge', 'admin']} />}>
          <Route path="/incharge/dashboard" element={<InChargeDashboard initialTab="Pending" />} />
          <Route path="/incharge/pending" element={<InChargeDashboard initialTab="Pending" />} />
          <Route path="/incharge/bookings" element={<InChargeDashboard initialTab="All" />} />
        </Route>
        <Route element={<RequireRole roles={['admin']} />}>
          <Route path="/admin/locations" element={<LocationAdministration />} />
          <Route path="/admin/accounts" element={<AccountAdministration />} />
          <Route path="/admin/*" element={<AdminDashboard />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Home />} />
  </Routes></HashRouter></AuthProvider>;
}

export default App;
