import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  PlusCircle,
  FileSearch,
  Globe,
  BookMarked,
  BarChart3,
  Settings,
  Shield,
  LogOut,
  Languages,
  TrendingUp,
  GitCompare,
  Users,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { FloatingChat } from './FloatingChat';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user, accounts, isAdmin, logout, switchAccount, removeAccount } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const toggleLanguage = () => {
    const next = isHi ? 'en' : 'hi';
    void i18n.changeLanguage(next);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/auth/signin');
  };

  const handleSwitch = async (userId: string) => {
    try {
      await switchAccount(userId);
      setSwitcherOpen(false);
      toast.success(isHi ? 'खाता बदल दिया गया' : 'Switched account');
      navigate('/app');
    } catch {
      toast.error(isHi ? 'सत्र समाप्त — कृपया पुनः साइन इन करें' : 'Session expired — please sign in again');
    }
  };

  const navItems = [
    { to: '/app', label: t('nav.overview'), icon: LayoutDashboard },
    { to: '/app/new', label: t('nav.newInvestigation'), icon: PlusCircle },
    { to: '/app/investigations', label: t('nav.investigations'), icon: FileSearch },
    { to: '/app/compare', label: isHi ? 'तुलना करें' : 'Compare', icon: GitCompare },
    { to: '/trending', label: isHi ? 'ट्रेंडिंग' : 'Trending', icon: TrendingUp },
    { to: '/app/sources', label: t('nav.sourceExplorer'), icon: Globe },
    { to: '/app/library', label: t('nav.library'), icon: BookMarked },
    { to: '/app/analytics', label: t('nav.analytics'), icon: BarChart3 },
    { to: '/app/settings', label: t('nav.settings'), icon: Settings },
    ...(isAdmin ? [{ to: '/app/admin', label: t('nav.admin'), icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <aside className="w-full md:w-64 md:sticky md:top-0 md:h-screen md:shrink-0 border-b md:border-b-0 md:border-r border-border bg-card/95 backdrop-blur-sm flex flex-col z-30">
        <div className="p-4 border-b border-border flex items-center justify-between gap-2">
          <Link to="/app" className="text-lg font-bold tracking-tight text-foreground">
            {t('app.name')}
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-border hover:bg-muted transition-colors"
              title="Switch language"
            >
              <Languages className="w-3.5 h-3.5" />
              {isHi ? 'HI' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setSwitcherOpen((o) => !o)}
              className="md:hidden inline-flex items-center p-1.5 rounded border border-border hover:bg-muted"
              title={isHi ? 'खाता बदलें' : 'Switch account'}
            >
              <Users className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="md:hidden inline-flex items-center p-1.5 rounded border border-border hover:bg-muted text-muted-foreground"
              title={t('auth.signOut')}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1 overflow-x-auto md:overflow-y-auto flex md:block gap-1">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active =
              to === '/app'
                ? location.pathname === '/app'
                : location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground hover:translate-x-0.5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border space-y-2 relative">
          {user && (
            <button
              type="button"
              onClick={() => setSwitcherOpen((o) => !o)}
              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted transition-colors hidden md:flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
              </div>
              <Users className="w-4 h-4 shrink-0 text-muted-foreground" />
            </button>
          )}

          {switcherOpen && (
            <div className="bg-card border border-border rounded-xl shadow-lg p-2 space-y-1 text-xs">
              <p className="px-2 py-1 font-semibold text-muted-foreground">
                {isHi ? 'खाता बदलें' : 'Switch account'}
              </p>
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between gap-1 px-2 py-1.5 rounded hover:bg-muted">
                  <button
                    type="button"
                    onClick={() => void handleSwitch(acc.id)}
                    className="flex-1 text-left min-w-0"
                  >
                    <p className={`font-medium truncate ${acc.isActive ? 'text-primary' : 'text-foreground'}`}>
                      {acc.name} {acc.isActive ? '✓' : ''}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{acc.email}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeAccount(acc.id)}
                    className="p-1 text-muted-foreground hover:text-red-600"
                    title={isHi ? 'हटाएं' : 'Remove'}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <Link
                to="/auth/signin?add=1"
                onClick={() => setSwitcherOpen(false)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-muted text-primary font-medium"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {isHi ? 'दूसरा खाता जोड़ें' : 'Add another account'}
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('auth.signOut')}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <main key={location.pathname} className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto animate-page-in">
          {children}
        </main>
        <footer className="px-6 py-3 border-t border-border text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>{t('methodology.stance')}</span>
          <div className="flex flex-wrap gap-4">
            <Link to="/about" className="hover:underline">{isHi ? 'हमारे बारे में' : 'About'}</Link>
            <Link to="/methodology" className="hover:underline">{isHi ? 'यह कैसे काम करता है' : 'How It Works'}</Link>
            <Link to="/privacy" className="hover:underline">{isHi ? 'गोपनीयता' : 'Privacy'}</Link>
            <Link to="/terms" className="hover:underline">{isHi ? 'शर्तें' : 'Terms'}</Link>
          </div>
        </footer>
      </div>

      <FloatingChat />
    </div>
  );
}
