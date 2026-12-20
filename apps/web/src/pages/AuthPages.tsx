import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-1">
          <Link to="/" className="text-lg font-bold text-primary">{t('app.name')}</Link>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        </div>
        {children}
      </div>
    </div>
  );
}

function getErrMessage(err: unknown): string {
  const maybe = err as { response?: { data?: { error?: { message?: string } } } };
  return maybe.response?.data?.error?.message ?? 'Request failed';
}

export function SignInPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      navigate('/app');
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.signIn')}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">{t('auth.email')}</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">{t('auth.password')}</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t('app.loading') : t('auth.signIn')}
        </button>
      </form>
      <div className="text-sm text-center space-y-2 text-muted-foreground">
        <p><Link to="/auth/forgot-password" className="text-primary hover:underline">{t('auth.forgotPassword')}</Link></p>
        <p>{t('auth.noAccount')} <Link to="/auth/signup" className="text-primary hover:underline">{t('auth.signUp')}</Link></p>
      </div>
    </AuthCard>
  );
}

export function SignUpPage() {
  const { t } = useTranslation();
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register(name, email, password);
      toast.success('Account created! Please sign in.');
      navigate('/auth/signin');
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.signUp')}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">{t('auth.name')}</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">{t('auth.email')}</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">{t('auth.password')}</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
          <p className="text-xs text-muted-foreground">Min 8 chars, uppercase, lowercase, and a number.</p>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t('app.loading') : t('auth.signUp')}
        </button>
      </form>
      <p className="text-sm text-center text-muted-foreground">
        {t('auth.alreadyHaveAccount')} <Link to="/auth/signin" className="text-primary hover:underline">{t('auth.signIn')}</Link>
      </p>
    </AuthCard>
  );
}

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/verify-email', { token });
      setDone(true);
      toast.success(t('auth.emailVerified'));
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.verifyEmail')}>
      {done ? (
        <div className="text-center space-y-4">
          <p className="text-sm text-emerald-700">{t('auth.emailVerified')}</p>
          <Link to="/auth/signin" className="text-primary underline text-sm">{t('auth.signIn')}</Link>
        </div>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <input
            required
            placeholder="Verification token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium"
          >
            {busy ? t('app.loading') : t('auth.verifyEmail')}
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      toast.error(getErrMessage(err));
    }
  };

  return (
    <AuthCard title={t('auth.forgotPassword')}>
      {sent ? (
        <p className="text-sm text-muted-foreground text-center">
          If an account exists for that email, a reset link has been sent.
        </p>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <input
            type="email"
            required
            placeholder={t('auth.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
            {t('app.submit')}
          </button>
        </form>
      )}
      <p className="text-sm text-center"><Link to="/auth/signin" className="text-primary hover:underline">{t('auth.signIn')}</Link></p>
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success(t('auth.passwordReset'));
      navigate('/auth/signin');
    } catch (err) {
      toast.error(getErrMessage(err));
    }
  };

  return (
    <AuthCard title={t('auth.resetPassword')}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <input
          required
          placeholder="Reset token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        />
        <input
          type="password"
          required
          minLength={8}
          placeholder={t('auth.newPassword')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        />
        <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
          {t('auth.resetPassword')}
        </button>
      </form>
    </AuthCard>
  );
}
