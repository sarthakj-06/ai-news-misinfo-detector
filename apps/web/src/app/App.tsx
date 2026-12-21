import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '../lib/auth';
import { ThemeProvider } from '../lib/theme';
import { AppShell } from '../components/Layout';
import { Skeleton } from '../components/ui';

const LandingPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.LandingPage })));
const TrendingPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.TrendingPage })));
const PublicReportPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.PublicReportPage })));
const SharedReportPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.SharedReportPage })));
const AboutPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.AboutPage })));
const MethodologyPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.MethodologyPage })));
const PrivacyPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('../pages/PublicPages').then((m) => ({ default: m.TermsPage })));

const SignInPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SignInPage })));
const SignUpPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.SignUpPage })));
const VerifyEmailPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.VerifyEmailPage })));
const ForgotPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));

const OverviewPage = lazy(() => import('../pages/DashboardPages').then((m) => ({ default: m.OverviewPage })));
const NewInvestigationPage = lazy(() => import('../pages/DashboardPages').then((m) => ({ default: m.NewInvestigationPage })));
const InvestigationsListPage = lazy(() => import('../pages/DashboardPages').then((m) => ({ default: m.InvestigationsListPage })));
const InvestigationDetailPage = lazy(() => import('../pages/InvestigationDetailPage').then((m) => ({ default: m.InvestigationDetailPage })));

const AnalyticsPage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.AnalyticsPage })));
const ComparePage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.ComparePage })));
const SourceExplorerPage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.SourceExplorerPage })));
const LibraryPage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.LibraryPage })));
const SettingsPage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.SettingsPage })));
const AdminPage = lazy(() => import('../pages/ExplorerPages').then((m) => ({ default: m.AdminPage })));

const PageLoader = () => (
  <div className="min-h-screen bg-background flex items-center justify-center p-6" aria-busy="true" aria-label="Loading">
    <div className="w-full max-w-md space-y-4">
      <Skeleton className="h-8 w-40 mx-auto" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6 mx-auto" />
    </div>
  </div>
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/auth/signin" replace />;
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="space-y-4 py-4" aria-busy="true">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        }
      >
        {children}
      </Suspense>
    </AppShell>
  );
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return null;
  if (!isAdmin) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/trending" element={<TrendingPage />} />
          <Route path="/public/:id" element={<PublicReportPage />} />
          <Route path="/share/:token" element={<SharedReportPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/methodology" element={<MethodologyPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          {/* Auth */}
          <Route path="/auth/signup" element={<SignUpPage />} />
          <Route path="/auth/signin" element={<SignInPage />} />
          <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
          <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />

          {/* Authenticated App */}
          <Route path="/app" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
          <Route path="/app/new" element={<ProtectedRoute><NewInvestigationPage /></ProtectedRoute>} />
          <Route path="/app/investigations" element={<ProtectedRoute><InvestigationsListPage /></ProtectedRoute>} />
          <Route path="/app/investigations/:id" element={<ProtectedRoute><InvestigationDetailPage /></ProtectedRoute>} />
          <Route path="/app/compare" element={<ProtectedRoute><ComparePage /></ProtectedRoute>} />
          <Route path="/app/sources" element={<ProtectedRoute><SourceExplorerPage /></ProtectedRoute>} />
          <Route path="/app/library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
          <Route path="/app/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="/app/admin" element={<ProtectedRoute><AdminRoute><AdminPage /></AdminRoute></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
    </ThemeProvider>
  );
}
