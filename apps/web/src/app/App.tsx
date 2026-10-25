import { Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// Pages — will be implemented in subsequent milestones
// For M1, we render minimal working stubs

function LandingPage() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="max-w-xl text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent text-accent-foreground text-sm font-medium border border-accent-foreground/10">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          Beta
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-foreground">
          {t('app.name')}
        </h1>
        <p className="text-lg text-muted-foreground leading-relaxed">
          {t('app.tagline')}
        </p>
        <div className="flex gap-3 justify-center">
          <a
            href="/auth/signup"
            className="inline-flex items-center px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
          >
            {t('auth.signUp')}
          </a>
          <a
            href="/auth/signin"
            className="inline-flex items-center px-6 py-2.5 rounded-lg border border-border bg-card text-foreground font-medium hover:bg-muted transition-colors"
          >
            {t('auth.signIn')}
          </a>
        </div>
        <p className="text-xs text-muted-foreground mt-8">
          Verity AI examines evidence. It is not an infallible truth detector.
        </p>
      </div>
    </div>
  );
}

function ComingSoon({ title }: { title: string }) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center space-y-4">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        <p className="text-muted-foreground">This page is being built.</p>
        <a href="/" className="text-primary underline text-sm">← Back to home</a>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth/signup" element={<ComingSoon title="Create account" />} />
      <Route path="/auth/signin" element={<ComingSoon title="Sign in" />} />
      <Route path="/auth/verify-email" element={<ComingSoon title="Verify email" />} />
      <Route path="/auth/forgot-password" element={<ComingSoon title="Forgot password" />} />
      <Route path="/auth/reset-password" element={<ComingSoon title="Reset password" />} />
      <Route path="/methodology" element={<ComingSoon title="Methodology" />} />
      <Route path="/privacy" element={<ComingSoon title="Privacy" />} />
      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
