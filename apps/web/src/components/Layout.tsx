import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
} from 'lucide-react';
import { useAuth } from '../lib/auth';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const toggleLanguage = () => {
    const next = i18n.language?.startsWith('hi') ? 'en' : 'hi';
    void i18n.changeLanguage(next);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/auth/signin');
  };

  const navItems = [
    { to: '/app', label: t('nav.overview'), icon: LayoutDashboard },
    { to: '/app/new', label: t('nav.newInvestigation'), icon: PlusCircle },
    { to: '/app/investigations', label: t('nav.investigations'), icon: FileSearch },
    { to: '/app/sources', label: t('nav.sourceExplorer'), icon: Globe },
    { to: '/app/library', label: t('nav.library'), icon: BookMarked },
    { to: '/app/analytics', label: t('nav.analytics'), icon: BarChart3 },
    { to: '/app/settings', label: t('nav.settings'), icon: Settings },
    ...(isAdmin ? [{ to: '/app/admin', label: t('nav.admin'), icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-border bg-card flex flex-col">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <Link to="/app" className="text-lg font-bold tracking-tight text-foreground">
            {t('app.name')}
          </Link>
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-border hover:bg-muted transition-colors"
            title="Switch language"
          >
            <Languages className="w-3.5 h-3.5" />
            {i18n.language?.startsWith('hi') ? 'HI' : 'EN'}
          </button>
        </div>

        <nav className="p-3 space-y-1 flex-1 overflow-x-auto flex md:block gap-1">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active =
              to === '/app'
                ? location.pathname === '/app'
                : location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border hidden md:block space-y-2">
          {user && (
            <div className="px-2 py-1">
              <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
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
        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">{children}</main>
        <footer className="px-6 py-3 border-t border-border text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>{t('methodology.stance')}</span>
          <div className="flex gap-4">
            <Link to="/methodology" className="hover:underline">{t('methodology.title')}</Link>
            <Link to="/privacy" className="hover:underline">Privacy</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
