import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, hasActiveWorkspaceTab, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { ClientDetailPage } from './pages/admin/ClientDetailPage';
import { ClientsPage } from './pages/admin/ClientsPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { DocumentsPage } from './pages/admin/DocumentsPage';
import { FinancePage } from './pages/admin/FinancePage';
import { HandoversPage } from './pages/admin/HandoversPage';
import { DatabasesPage, DomainsPage, HostingPage } from './pages/admin/InfrastructurePages';
import { BackupsPage, NotificationsPage } from './pages/admin/NotificationsAndBackupsPages';
import { SettingsPage } from './pages/admin/SettingsPage';
import { SystemDetailPage } from './pages/admin/SystemDetailPage';
import { SystemsPage } from './pages/admin/SystemsPage';
import { TasksPage } from './pages/admin/TasksPage';
import { VaultPage } from './pages/admin/VaultPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { HomePage } from './pages/public/HomePage';
import { LoginPage } from './pages/public/LoginPage';
import { ProjectsPage } from './pages/public/ProjectsPage';
import { ServicesPage } from './pages/public/ServicesPage';

function ProtectedRoute({ children, perm }: { children: React.ReactNode; perm?: string }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F6FA] dark:bg-[#071B3A] text-sm font-medium">
        Loading workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (perm && user.role !== 'Super Admin' && !user.permissions.includes('all') && !user.permissions.includes(perm)) {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
}

function WorkspaceSessionGuard() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const location = useLocation();
  const wasInAdminRef = useRef(location.pathname.startsWith('/admin'));

  useLayoutEffect(() => {
    const nowInAdmin = location.pathname.startsWith('/admin');
    const wasInAdmin = wasInAdminRef.current;
    wasInAdminRef.current = nowInAdmin;

    if (wasInAdmin && !nowInAdmin && user) {
      void logout();
      showToast(t.auth.sessionLocked, 'info');
    }
  }, [location.pathname, user, logout, showToast, t.auth.sessionLocked]);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && window.location.pathname.startsWith('/admin') && !hasActiveWorkspaceTab()) {
        void logout();
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [logout]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <WorkspaceSessionGuard />
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/services" element={<ServicesPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/login" element={<LoginPage />} />
                </Route>

                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="systems" element={<ProtectedRoute perm="systems"><SystemsPage /></ProtectedRoute>} />
                  <Route path="systems/:id" element={<ProtectedRoute perm="systems"><SystemDetailPage /></ProtectedRoute>} />
                  <Route path="vault" element={<ProtectedRoute perm="vault"><VaultPage /></ProtectedRoute>} />
                  <Route path="clients" element={<ProtectedRoute perm="clients"><ClientsPage /></ProtectedRoute>} />
                  <Route path="clients/:id" element={<ProtectedRoute perm="clients"><ClientDetailPage /></ProtectedRoute>} />
                  <Route path="handovers" element={<ProtectedRoute perm="handovers"><HandoversPage /></ProtectedRoute>} />
                  <Route path="domains" element={<ProtectedRoute perm="domains"><DomainsPage /></ProtectedRoute>} />
                  <Route path="hosting" element={<ProtectedRoute perm="hosting"><HostingPage /></ProtectedRoute>} />
                  <Route path="databases" element={<ProtectedRoute perm="databases"><DatabasesPage /></ProtectedRoute>} />
                  <Route path="tasks" element={<ProtectedRoute perm="tasks"><TasksPage /></ProtectedRoute>} />
                  <Route path="documents" element={<ProtectedRoute perm="documents"><DocumentsPage /></ProtectedRoute>} />
                  <Route path="finance" element={<ProtectedRoute perm="finance"><FinancePage /></ProtectedRoute>} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="backups" element={<ProtectedRoute perm="backups"><BackupsPage /></ProtectedRoute>} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
