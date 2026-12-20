import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '../lib/auth';
import { AppShell } from '../components/Layout';
import {
  SignInPage,
  SignUpPage,
  VerifyEmailPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from '../pages/AuthPages';
import {
  OverviewPage,
  NewInvestigationPage,
  InvestigationsListPage,
} from '../pages/DashboardPages';
import { InvestigationDetailPage } from '../pages/InvestigationDetailPage';
import {
  AnalyticsPage,
  SourceExplorerPage,
  LibraryPage,
  SettingsPage,
  AdminPage,
} from '../pages/ExplorerPages';
import {
  LandingPage,
  SharedReportPage,
  MethodologyPage,
  PrivacyPage,
} from '../pages/PublicPages';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading...</div>;
  }
  if (!user) return <Navigate to="/auth/signin" replace />;
  return <AppShell>{children}</AppShell>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return null;
  if (!isAdmin) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth/signup" element={<SignUpPage />} />
        <Route path="/auth/signin" element={<SignInPage />} />
        <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
        <Route path="/share/:token" element={<SharedReportPage />} />
        <Route path="/methodology" element={<MethodologyPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        {/* Authenticated App */}
        <Route path="/app" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
        <Route path="/app/new" element={<ProtectedRoute><NewInvestigationPage /></ProtectedRoute>} />
        <Route path="/app/investigations" element={<ProtectedRoute><InvestigationsListPage /></ProtectedRoute>} />
        <Route path="/app/investigations/:id" element={<ProtectedRoute><InvestigationDetailPage /></ProtectedRoute>} />
        <Route path="/app/sources" element={<ProtectedRoute><SourceExplorerPage /></ProtectedRoute>} />
        <Route path="/app/library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
        <Route path="/app/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
        <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        <Route path="/app/admin" element={<ProtectedRoute><AdminRoute><AdminPage /></AdminRoute></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
