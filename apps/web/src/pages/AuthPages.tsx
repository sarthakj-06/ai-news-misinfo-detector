import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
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

function GoogleSignInButton({ onSuccess }: { onSuccess: () => void }) {
  const { googleLogin } = useAuth();
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const btnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get<{ data: { enabled: boolean; clientId: string | null } }>('/auth/google/config')
      .then((res) => {
        setEnabled(res.data.data.enabled);
        setClientId(res.data.data.clientId);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled || !clientId || !btnRef.current) return;
    const renderBtn = () => {
      const g = (window as unknown as { google?: { accounts?: { id?: { initialize: (o: unknown) => void; renderButton: (el: HTMLElement, o: unknown) => void } } } }).google;
      if (!g?.accounts?.id || !btnRef.current) return;
      g.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) return;
          try {
            await googleLogin(resp.credential);
            onSuccess();
          } catch (err) {
            toast.error(getErrMessage(err));
          }
        },
      });
      g.accounts.id.renderButton(btnRef.current, { theme: 'outline', size: 'large', width: 340 });
    };

    if (!document.getElementById('google-gis-script')) {
      const script = document.createElement('script');
      script.id = 'google-gis-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderBtn;
      document.head.appendChild(script);
    } else {
      renderBtn();
    }
  }, [enabled, clientId, googleLogin, onSuccess]);

  if (!enabled) {
    return (
      <button
        type="button"
        onClick={() =>
          toast.info(
            isHi
              ? 'Google साइन-इन अभी कॉन्फ़िगर नहीं है (सर्वर env में GOOGLE_CLIENT_ID जोड़ें)।'
              : 'Google Sign-In requires GOOGLE_CLIENT_ID in backend env.',
          )
        }
        className="w-full py-2.5 px-4 rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium flex items-center justify-center gap-2"
      >
        <span>G</span>
        <span>{isHi ? 'Google से जारी रखें' : 'Continue with Google'}</span>
      </button>
    );
  }
  return <div ref={btnRef} className="flex justify-center" />;
}

export function SignInPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user, loading, login, sendPhoneOtp, verifyPhoneOtp, accounts, switchAccount } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const addingAccount = params.get('add') === '1';
  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [smsSent, setSmsSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && user && !addingAccount) {
    return <Navigate to="/app" replace />;
  }

  const onEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      navigate('/app', { replace: true });
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onSendOtp = async () => {
    setBusy(true);
    try {
      const res = await sendPhoneOtp(phone);
      setOtpSent(true);
      setSmsSent(Boolean(res.smsSent));
      setDevOtpHint(res.devOtp ?? null);
      toast.success(res.smsSent ? (isHi ? 'फ़ोन पर SMS OTP भेजा गया' : 'SMS OTP sent to your phone') : (isHi ? 'लोकल देव OTP तैयार' : 'Dev OTP generated'));
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await verifyPhoneOtp(phone, otp);
      navigate('/app', { replace: true });
    } catch (err) {
      toast.error(getErrMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.signIn')}>
      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted text-xs font-medium">
        <button
          type="button"
          onClick={() => setMode('email')}
          className={`py-1.5 rounded-md ${mode === 'email' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
        >
          {isHi ? 'ईमेल' : 'Email'}
        </button>
        <button
          type="button"
          onClick={() => setMode('phone')}
          className={`py-1.5 rounded-md ${mode === 'phone' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
        >
          {isHi ? 'फ़ोन नंबर (OTP)' : 'Phone (OTP)'}
        </button>
      </div>

      {mode === 'email' ? (
        <form onSubmit={(e) => void onEmailSubmit(e)} className="space-y-4">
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
      ) : (
        <form onSubmit={(e) => void onVerifyOtp(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">{isHi ? 'फ़ोन नंबर' : 'Phone number'}</label>
            <div className="flex gap-2">
              <input
                type="tel"
                required
                placeholder="+919876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm"
              />
              <button
                type="button"
                disabled={busy || !phone.trim()}
                onClick={() => void onSendOtp()}
                className="px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                {isHi ? 'OTP भेजें' : 'Send OTP'}
              </button>
            </div>
          </div>
          {otpSent && (
            <>
              {devOtpHint && !smsSent && (
                <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5 space-y-1">
                  <p>
                    <span className="font-semibold">Local Dev OTP:</span>{' '}
                    <span className="font-mono font-bold">{devOtpHint}</span>
                  </p>
                  <p className="text-[11px] opacity-80">
                    Real SMS delivery requires Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) in backend env.
                  </p>
                </div>
              )}
              <div className="space-y-1">
                <label className="text-sm font-medium">OTP</label>
                <input
                  required
                  maxLength={6}
                  placeholder="6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm tracking-widest"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
              >
                {busy ? t('app.loading') : isHi ? 'सत्यापित करें और साइन इन करें' : 'Verify & Sign in'}
              </button>
            </>
          )}
        </form>
      )}

      <div className="relative text-center">
        <span className="bg-card px-2 text-xs text-muted-foreground relative z-10">{isHi ? 'या' : 'or'}</span>
        <div className="absolute inset-x-0 top-1/2 border-t border-border" />
      </div>

      <GoogleSignInButton onSuccess={() => navigate('/app')} />

      {accounts.length > 0 && (
        <div className="border-t border-border pt-4 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            {isHi ? 'सहेजे गए खातों पर स्विच करें' : 'Switch to a saved account'}
          </p>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => void switchAccount(acc.id).then(() => navigate('/app')).catch((e) => toast.error(getErrMessage(e)))}
              className="w-full text-left px-3 py-2 rounded-lg border border-border hover:bg-muted text-xs"
            >
              <span className="font-medium">{acc.name}</span>{' '}
              <span className="text-muted-foreground">({acc.email})</span>
            </button>
          ))}
        </div>
      )}

      <div className="text-sm text-center space-y-2 text-muted-foreground">
        <p><Link to="/auth/forgot-password" className="text-primary hover:underline">{t('auth.forgotPassword')}</Link></p>
        <p>{t('auth.noAccount')} <Link to="/auth/signup" className="text-primary hover:underline">{t('auth.signUp')}</Link></p>
      </div>
    </AuthCard>
  );
}

export function SignUpPage() {
  const { t } = useTranslation();
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) {
    return <Navigate to="/app" replace />;
  }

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
      <GoogleSignInButton onSuccess={() => navigate('/app')} />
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
