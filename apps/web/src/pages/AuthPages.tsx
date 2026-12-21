import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  BrandMark,
  Button,
  Card,
  Input,
  Label,
  LanguageToggle,
  ThemeToggle,
  notify,
} from '../components/ui';
import { Loader2, ArrowLeft } from 'lucide-react';
import { FloatingChat } from '../components/FloatingChat';

function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between max-w-6xl w-full mx-auto">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground min-h-[44px]">
          <ArrowLeft className="w-4 h-4" />
          <span>{isHi ? 'होम' : 'Home'}</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center p-4 pb-10">
        <Card className="w-full max-w-md p-6 sm:p-8 space-y-6 shadow-elevated">
          <div className="text-center space-y-2">
            <Link to="/" className="inline-flex items-center justify-center gap-2.5">
              <BrandMark />
              <span className="text-lg font-bold tracking-tight text-foreground">{t('app.name')}</span>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </Card>
      </main>
      <FloatingChat />
    </div>
  );
}

function getErrMessage(err: unknown, fallback: string): string {
  const maybe = err as { response?: { data?: { error?: { message?: string } } } };
  return maybe.response?.data?.error?.message ?? fallback;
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
      const g = (
        window as unknown as {
          google?: {
            accounts?: {
              id?: {
                initialize: (o: unknown) => void;
                renderButton: (el: HTMLElement, o: unknown) => void;
              };
            };
          };
        }
      ).google;
      if (!g?.accounts?.id || !btnRef.current) return;
      g.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) return;
          try {
            await googleLogin(resp.credential);
            onSuccess();
          } catch (err) {
            notify.error(getErrMessage(err, isHi ? 'Google साइन-इन विफल' : 'Google Sign-In failed'));
          }
        },
      });
      g.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        width: Math.min(340, btnRef.current.clientWidth || 320),
      });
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
  }, [enabled, clientId, googleLogin, onSuccess, isHi]);

  if (!enabled) {
    return (
      <Button
        variant="outline"
        className="w-full"
        onClick={() =>
          notify.info(
            isHi
              ? 'Google साइन-इन अभी कॉन्फ़िगर नहीं है (सर्वर env में GOOGLE_CLIENT_ID जोड़ें)।'
              : 'Google Sign-In requires GOOGLE_CLIENT_ID in backend env.',
          )
        }
      >
        <span className="font-bold text-primary">G</span>
        <span>{isHi ? 'Google से जारी रखें' : 'Continue with Google'}</span>
      </Button>
    );
  }
  return <div ref={btnRef} className="flex justify-center w-full overflow-hidden" />;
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
      notify.error(getErrMessage(err, isHi ? 'साइन इन विफल' : 'Sign in failed'));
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
      notify.success(
        res.smsSent
          ? isHi ? 'फ़ोन पर SMS OTP भेजा गया' : 'SMS OTP sent to your phone'
          : isHi ? 'लोकल देव OTP तैयार' : 'Dev OTP generated',
      );
    } catch (err) {
      notify.error(getErrMessage(err, isHi ? 'OTP भेजने में त्रुटि' : 'Failed to send OTP'));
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
      notify.error(getErrMessage(err, isHi ? 'OTP सत्यापन विफल' : 'OTP verification failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title={t('auth.signIn')}
      subtitle={isHi ? 'अपनी तथ्य-जांच रिपोर्ट और शोध पुस्तकालय तक पहुंचें।' : 'Access your fact-check reports and research library.'}
    >
      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'email'}
          onClick={() => setMode('email')}
          className={`min-h-[44px] sm:min-h-[38px] rounded-md text-sm font-medium transition-colors ${
            mode === 'email' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {isHi ? 'ईमेल' : 'Email'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'phone'}
          onClick={() => setMode('phone')}
          className={`min-h-[44px] sm:min-h-[38px] rounded-md text-sm font-medium transition-colors ${
            mode === 'phone' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {isHi ? 'फ़ोन (OTP)' : 'Phone (OTP)'}
        </button>
      </div>

      {mode === 'email' ? (
        <form onSubmit={(e) => void onEmailSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="signin-email">{t('auth.email')}</Label>
            <Input
              id="signin-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="signin-password">{t('auth.password')}</Label>
            <Input
              id="signin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full" size="lg">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('auth.signIn')}
          </Button>
        </form>
      ) : (
        <form onSubmit={(e) => void onVerifyOtp(e)} className="space-y-4">
          <div>
            <Label htmlFor="signin-phone">{isHi ? 'फ़ोन नंबर' : 'Phone number'}</Label>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="signin-phone"
                type="tel"
                required
                placeholder="+919876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="outline"
                disabled={busy || !phone.trim()}
                onClick={() => void onSendOtp()}
                className="shrink-0"
              >
                {isHi ? 'OTP भेजें' : 'Send OTP'}
              </Button>
            </div>
          </div>
          {otpSent && (
            <>
              {devOtpHint && !smsSent && (
                <div className="text-sm tone-partial border rounded-lg p-3 space-y-1">
                  <p>
                    <span className="font-semibold">Local Dev OTP:</span>{' '}
                    <span className="font-mono font-bold">{devOtpHint}</span>
                  </p>
                  <p className="text-xs opacity-90">
                    {isHi
                      ? 'असली SMS के लिए सर्वर env में Twilio कुंजियाँ जोड़ें।'
                      : 'Real SMS delivery requires Twilio credentials in backend env.'}
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="signin-otp">OTP</Label>
                <Input
                  id="signin-otp"
                  required
                  maxLength={6}
                  placeholder={isHi ? '6 अंकों का कोड' : '6-digit code'}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="tracking-widest font-mono"
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full" size="lg">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {isHi ? 'सत्यापित करें और साइन इन करें' : 'Verify & Sign in'}
              </Button>
            </>
          )}
        </form>
      )}

      <div className="relative text-center">
        <span className="bg-card px-3 text-xs text-muted-foreground relative z-10">{isHi ? 'या' : 'or'}</span>
        <div className="absolute inset-x-0 top-1/2 border-t border-border" />
      </div>

      <GoogleSignInButton onSuccess={() => navigate('/app')} />

      {accounts.length > 0 && (
        <div className="border-t border-border pt-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">
            {isHi ? 'सहेजे गए खातों पर स्विच करें' : 'Switch to a saved account'}
          </p>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() =>
                void switchAccount(acc.id)
                  .then(() => navigate('/app'))
                  .catch((e) => notify.error(getErrMessage(e, isHi ? 'सत्र समाप्त' : 'Session expired')))
              }
              className="w-full text-left px-3.5 min-h-[44px] rounded-lg border border-border bg-background hover:bg-muted text-sm transition-colors"
            >
              <span className="font-medium text-foreground">{acc.name}</span>{' '}
              <span className="text-muted-foreground text-xs">({acc.email})</span>
            </button>
          ))}
        </div>
      )}

      <div className="text-sm text-center space-y-2 text-muted-foreground">
        <p>
          <Link to="/auth/forgot-password" className="text-primary font-medium hover:underline">
            {t('auth.forgotPassword')}
          </Link>
        </p>
        <p>
          {t('auth.noAccount')}{' '}
          <Link to="/auth/signup" className="text-primary font-medium hover:underline">
            {t('auth.signUp')}
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}

export function SignUpPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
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
      notify.success(isHi ? 'खाता बन गया! कृपया साइन इन करें।' : 'Account created! Please sign in.');
      navigate('/auth/signin');
    } catch (err) {
      notify.error(getErrMessage(err, isHi ? 'खाता बनाने में त्रुटि' : 'Registration failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title={t('auth.signUp')}
      subtitle={isHi ? 'निःशुल्क खाता बनाएं और साक्ष्य-आधारित जांच शुरू करें।' : 'Create a free account to start verifying claims.'}
    >
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div>
          <Label htmlFor="signup-name">{t('auth.name')}</Label>
          <Input id="signup-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="signup-email">{t('auth.email')}</Label>
          <Input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="signup-password">{t('auth.password')}</Label>
          <Input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-muted-foreground mt-1.5">
            {isHi ? 'कम से कम 8 अक्षर, बड़ा/छोटा अक्षर और एक अंक।' : 'Min 8 chars, uppercase, lowercase, and a number.'}
          </p>
        </div>
        <Button type="submit" disabled={busy} className="w-full" size="lg">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {t('auth.signUp')}
        </Button>
      </form>
      <GoogleSignInButton onSuccess={() => navigate('/app')} />
      <p className="text-sm text-center text-muted-foreground">
        {t('auth.alreadyHaveAccount')}{' '}
        <Link to="/auth/signin" className="text-primary font-medium hover:underline">
          {t('auth.signIn')}
        </Link>
      </p>
    </AuthCard>
  );
}

export function VerifyEmailPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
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
      notify.success(t('auth.emailVerified'));
    } catch (err) {
      notify.error(getErrMessage(err, isHi ? 'सत्यापन विफल' : 'Verification failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.verifyEmail')}>
      {done ? (
        <div className="text-center space-y-4">
          <p className="text-sm font-medium tone-supported border rounded-lg p-3">{t('auth.emailVerified')}</p>
          <Link to="/auth/signin" className="inline-block text-primary font-medium underline text-sm">
            {t('auth.signIn')}
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="verify-token">{isHi ? 'सत्यापन टोकन' : 'Verification token'}</Label>
            <Input
              id="verify-token"
              required
              placeholder={isHi ? 'टोकन दर्ज करें' : 'Verification token'}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full" size="lg">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('auth.verifyEmail')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      notify.error(getErrMessage(err, isHi ? 'अनुरोध विफल' : 'Request failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.forgotPassword')}>
      {sent ? (
        <p className="text-sm tone-info border rounded-lg p-3.5 text-center">
          {isHi
            ? 'यदि उस ईमेल का खाता मौजूद है, तो रीसेट लिंक भेज दिया गया है।'
            : 'If an account exists for that email, a reset link has been sent.'}
        </p>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="forgot-email">{t('auth.email')}</Label>
            <Input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full" size="lg">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('app.submit')}
          </Button>
        </form>
      )}
      <p className="text-sm text-center">
        <Link to="/auth/signin" className="text-primary font-medium hover:underline">
          {t('auth.signIn')}
        </Link>
      </p>
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      notify.success(t('auth.passwordReset'));
      navigate('/auth/signin');
    } catch (err) {
      notify.error(getErrMessage(err, isHi ? 'पासवर्ड रीसेट विफल' : 'Password reset failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={t('auth.resetPassword')}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div>
          <Label htmlFor="reset-token">{isHi ? 'रीसेट टोकन' : 'Reset token'}</Label>
          <Input id="reset-token" required value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="reset-password">{t('auth.newPassword')}</Label>
          <Input
            id="reset-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy} className="w-full" size="lg">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {t('auth.resetPassword')}
        </Button>
      </form>
    </AuthCard>
  );
}
