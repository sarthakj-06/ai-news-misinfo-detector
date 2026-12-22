import { useState, useEffect, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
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
  TrendingUp,
  GitCompare,
  UserPlus,
  X,
  Menu,
  Search,
  Bell,
  CheckCheck,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { FloatingChat } from './FloatingChat';
import {
  BrandMark,
  Button,
  LanguageToggle,
  ThemeToggle,
  Skeleton,
  notify,
} from './ui';
import { cn } from '../lib/utils';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  data?: { investigationId?: string } | null;
}

function NotificationsMenu() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () =>
      (await api.get<{ data: { items: NotificationItem[]; unreadCount: number } }>('/notifications?limit=15')).data.data,
    refetchInterval: 60_000,
    retry: 1,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unread = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={isHi ? `सूचनाएं (${unread} अपठित)` : `Notifications (${unread} unread)`}
          className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-border bg-card text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center leading-none">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(calc(100vw-1.5rem),22rem)] bg-popover text-popover-foreground border border-border rounded-xl shadow-elevated overflow-hidden animate-fade-in"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{isHi ? 'सूचनाएं' : 'Notifications'}</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline min-h-[32px] px-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {isHi ? 'सभी पढ़े हुए' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  {isHi ? 'सूचनाएं लोड नहीं हो सकीं।' : 'Could not load notifications.'}
                </p>
                <Button variant="outline" size="sm" onClick={() => void refetch()}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isHi ? 'पुनः प्रयास करें' : 'Retry'}
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {isHi ? 'अभी कोई सूचना नहीं है।' : 'You are all caught up.'}
              </div>
            ) : (
              items.map((n) => {
                const invId = n.data && typeof n.data === 'object' ? n.data.investigationId : undefined;
                const inner = (
                  <div
                    className={cn(
                      'px-4 py-3 text-left transition-colors hover:bg-muted/60',
                      !n.readAt && 'bg-accent/40',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-foreground leading-snug">{n.title}</p>
                      {!n.readAt && <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.body}</p>
                    <p className="text-[11px] text-muted-foreground/80 mt-1">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                );
                return invId ? (
                  <DropdownMenu.Item asChild key={n.id}>
                    <Link
                      to={`/app/investigations/${invId}`}
                      onClick={() => {
                        if (!n.readAt) markRead.mutate(n.id);
                        setOpen(false);
                      }}
                      className="block focus:outline-none focus:bg-muted/60"
                    >
                      {inner}
                    </Link>
                  </DropdownMenu.Item>
                ) : (
                  <DropdownMenu.Item
                    key={n.id}
                    onSelect={(e) => {
                      e.preventDefault();
                      if (!n.readAt) markRead.mutate(n.id);
                    }}
                    className="block cursor-pointer focus:outline-none focus:bg-muted/60"
                  >
                    {inner}
                  </DropdownMenu.Item>
                );
              })
            )}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ProfileMenu() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user, accounts, isAdmin, logout, switchAccount, removeAccount } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  if (!user) return null;

  const initials = (user.name || user.email)
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/auth/signin');
  };

  const handleSwitch = async (userId: string) => {
    setOpen(false);
    try {
      await switchAccount(userId);
      notify.success(isHi ? 'खाता बदल दिया गया' : 'Switched account');
      navigate('/app');
    } catch {
      notify.error(isHi ? 'सत्र समाप्त — कृपया पुनः साइन इन करें' : 'Session expired — please sign in again');
    }
  };

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={isHi ? 'प्रोफ़ाइल मेनू' : 'Profile menu'}
          className="inline-flex items-center gap-2 min-h-[44px] px-2 rounded-lg border border-border bg-card hover:bg-muted transition-colors shrink-0"
        >
          <span className="w-7 h-7 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">
            {initials}
          </span>
          <span className="hidden xl:block text-sm font-medium text-foreground max-w-[120px] truncate">
            {user.name}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground hidden sm:block" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-72 bg-popover text-popover-foreground border border-border rounded-xl shadow-elevated p-1.5 animate-fade-in"
        >
          <div className="px-3 py-2.5 border-b border-border mb-1">
            <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>

          <DropdownMenu.Item asChild>
            <Link
              to="/app/settings"
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm hover:bg-muted focus:bg-muted focus:outline-none min-h-[44px]"
            >
              <Settings className="w-4 h-4 text-muted-foreground" />
              {t('nav.settings')}
            </Link>
          </DropdownMenu.Item>

          {isAdmin && (
            <DropdownMenu.Item asChild>
              <Link
                to="/app/admin"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm hover:bg-muted focus:bg-muted focus:outline-none min-h-[44px]"
              >
                <Shield className="w-4 h-4 text-muted-foreground" />
                {t('nav.admin')}
              </Link>
            </DropdownMenu.Item>
          )}

          {accounts.length > 0 && (
            <div className="border-t border-border mt-1 pt-1">
              <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {isHi ? 'खाता बदलें' : 'Switch account'}
              </p>
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg hover:bg-muted"
                >
                  <button
                    type="button"
                    onClick={() => void handleSwitch(acc.id)}
                    className="flex-1 text-left px-1 py-1 min-w-0 min-h-[40px]"
                  >
                    <p className={cn('text-sm font-medium truncate', acc.isActive && 'text-primary')}>
                      {acc.name} {acc.isActive ? '✓' : ''}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{acc.email}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      void removeAccount(acc.id);
                    }}
                    className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded text-muted-foreground hover:text-destructive"
                    aria-label={isHi ? 'हटाएं' : 'Remove'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <DropdownMenu.Item asChild>
                <Link
                  to="/auth/signin?add=1"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-primary font-medium hover:bg-muted focus:bg-muted focus:outline-none min-h-[44px]"
                >
                  <UserPlus className="w-4 h-4" />
                  {isHi ? 'दूसरा खाता जोड़ें' : 'Add another account'}
                </Link>
              </DropdownMenu.Item>
            </div>
          )}

          <div className="border-t border-border mt-1 pt-1">
            <DropdownMenu.Item asChild>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-destructive hover:bg-contradicted-bg focus:bg-contradicted-bg focus:outline-none min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                {t('auth.signOut')}
              </button>
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Close drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  // Escape closes mobile drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/app/investigations?q=${encodeURIComponent(q)}` : '/app/investigations');
    setMobileSearchOpen(false);
  };

  const navGroups = [
    {
      title: isHi ? 'मुख्य' : 'Workspace',
      items: [
        { to: '/app', label: t('nav.overview'), icon: LayoutDashboard },
        { to: '/app/new', label: t('nav.newInvestigation'), icon: PlusCircle },
        { to: '/app/investigations', label: t('nav.investigations'), icon: FileSearch },
        { to: '/app/library', label: t('nav.library'), icon: BookMarked },
      ],
    },
    {
      title: isHi ? 'शोध' : 'Explore',
      items: [
        { to: '/app/compare', label: isHi ? 'तुलना करें' : 'Compare', icon: GitCompare },
        { to: '/trending', label: isHi ? 'ट्रेंडिंग' : 'Trending', icon: TrendingUp },
        { to: '/app/sources', label: t('nav.sourceExplorer'), icon: Globe },
        { to: '/app/analytics', label: t('nav.analytics'), icon: BarChart3 },
      ],
    },
    {
      title: isHi ? 'खाता' : 'System',
      items: [
        { to: '/app/settings', label: t('nav.settings'), icon: Settings },
        ...(isAdmin ? [{ to: '/app/admin', label: t('nav.admin'), icon: Shield }] : []),
      ],
    },
  ];

  const bottomNav = [
    { to: '/app', label: isHi ? 'होम' : 'Home', icon: LayoutDashboard },
    { to: '/app/investigations', label: isHi ? 'इतिहास' : 'History', icon: FileSearch },
    { to: '/app/new', label: isHi ? 'जांच' : 'Check', icon: PlusCircle, primary: true },
    { to: '/app/library', label: isHi ? 'सहेजे' : 'Library', icon: BookMarked },
  ];

  const isActive = (to: string) =>
    to === '/app' ? location.pathname === '/app' : location.pathname.startsWith(to);

  const SidebarContent = (onItemClick?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
        <Link to="/app" onClick={onItemClick} className="flex items-center gap-2.5 min-w-0">
          <BrandMark />
          <span className="text-lg font-bold tracking-tight text-foreground truncate">
            {t('app.name')}
          </span>
        </Link>
        {onItemClick && (
          <button
            type="button"
            onClick={onItemClick}
            aria-label={t('app.close')}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label={isHi ? 'मुख्य नेविगेशन' : 'Main navigation'}>
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              {group.title}
            </p>
            {group.items.map(({ to, label, icon: Icon }) => {
              const active = isActive(to);
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onItemClick}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-border text-xs text-muted-foreground leading-relaxed shrink-0">
        {t('methodology.stance')}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex overflow-x-clip">
      {/* Desktop Sidebar (lg+) */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-border bg-card sticky top-0 h-screen z-30">
        {SidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide-out Drawer (< lg) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={isHi ? 'मेनू' : 'Navigation menu'}>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-[min(18rem,85vw)] bg-card border-r border-border shadow-elevated animate-slide-in-left">
            {SidebarContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-card/95 backdrop-blur-md border-b border-border px-3 sm:px-6 flex items-center justify-between gap-2">
          {mobileSearchOpen ? (
            <form onSubmit={handleSearch} className="flex items-center gap-2 w-full">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  autoFocus
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isHi ? 'अपनी रिपोर्ट खोजें...' : 'Search your reports...'}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-input bg-background text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileSearchOpen(false)} aria-label={t('app.close')}>
                <X className="w-5 h-5" />
              </Button>
            </form>
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label={isHi ? 'मेनू खोलें' : 'Open menu'}
                  className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-border bg-card text-foreground hover:bg-muted shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <Link to="/app" className="lg:hidden flex items-center gap-2 min-w-0">
                  <BrandMark className="w-7 h-7" />
                  <span className="font-bold text-base tracking-tight text-foreground truncate hidden sm:inline">
                    {t('app.name')}
                  </span>
                </Link>

                {/* Desktop Search Bar */}
                <form onSubmit={handleSearch} className="hidden md:block relative w-64 lg:w-80">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isHi ? 'अपनी रिपोर्ट खोजें...' : 'Search your reports...'}
                    aria-label={isHi ? 'रिपोर्ट खोजें' : 'Search reports'}
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </form>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(true)}
                  aria-label={t('app.search')}
                  className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-border bg-card text-foreground hover:bg-muted shrink-0"
                >
                  <Search className="w-4 h-4" />
                </button>
                <LanguageToggle />
                <ThemeToggle />
                <NotificationsMenu />
                <ProfileMenu />
              </div>
            </>
          )}
        </header>

        <main
          key={location.pathname}
          className="flex-1 px-4 py-5 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-6xl w-full mx-auto animate-page-in min-w-0"
        >
          {children}
        </main>

        <footer className="hidden md:flex px-6 py-4 border-t border-border text-xs text-muted-foreground flex-wrap items-center justify-between gap-2">
          <span>{t('methodology.stance')}</span>
          <div className="flex flex-wrap gap-4">
            <Link to="/about" className="hover:text-foreground hover:underline">{isHi ? 'हमारे बारे में' : 'About'}</Link>
            <Link to="/methodology" className="hover:text-foreground hover:underline">{isHi ? 'यह कैसे काम करता है' : 'How It Works'}</Link>
            <Link to="/privacy" className="hover:text-foreground hover:underline">{isHi ? 'गोपनीयता' : 'Privacy'}</Link>
            <Link to="/terms" className="hover:text-foreground hover:underline">{isHi ? 'शर्तें' : 'Terms'}</Link>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation (< md) */}
      <nav
        aria-label={isHi ? 'मोबाइल नेविगेशन' : 'Mobile navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur-md border-t border-border px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-0.5"
      >
        {bottomNav.map(({ to, label, icon: Icon, primary }) => {
          const active = isActive(to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-lg text-[11px] font-medium transition-colors',
                primary
                  ? 'text-primary'
                  : active
                    ? 'text-primary bg-accent/60'
                    : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {primary ? (
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground shadow-sm">
                  <Icon className="w-4 h-4" />
                </span>
              ) : (
                <Icon className="w-5 h-5" />
              )}
              <span className="truncate max-w-full px-0.5">{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-lg text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <Menu className="w-5 h-5" />
          <span>{isHi ? 'अधिक' : 'More'}</span>
        </button>
      </nav>

      <FloatingChat />
    </div>
  );
}

/* ── Consistent Public Shell (Landing, Trending, Info, Reports) ─────────── */
export function PublicShell({
  children,
  showChat = false,
}: {
  children: React.ReactNode;
  showChat?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 h-16 bg-card/95 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <BrandMark />
            <span className="font-bold text-lg tracking-tight text-foreground truncate">
              {t('app.name')}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-muted-foreground">
            <Link to="/trending" className="hover:text-foreground transition-colors">
              {isHi ? 'ट्रेंडिंग' : 'Trending'}
            </Link>
            <Link to="/methodology" className="hover:text-foreground transition-colors">
              {isHi ? 'यह कैसे काम करता है' : 'How It Works'}
            </Link>
            <Link to="/about" className="hover:text-foreground transition-colors">
              {isHi ? 'हमारे बारे में' : 'About'}
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle />
            <ThemeToggle />
            {user ? (
              <Link
                to="/app"
                className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
              >
                {isHi ? 'डैशबोर्ड' : 'Dashboard'}
              </Link>
            ) : (
              <Link
                to="/auth/signin"
                className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
              >
                {t('auth.signIn')}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={isHi ? 'मेनू' : 'Menu'}
              className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-border bg-card text-foreground hover:bg-muted"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden bg-card border-b border-border px-4 py-3 space-y-1 shadow-elevated animate-fade-in">
            <Link to="/trending" onClick={() => setMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-lg text-base font-medium hover:bg-muted">
              {isHi ? 'ट्रेंडिंग' : 'Trending'}
            </Link>
            <Link to="/methodology" onClick={() => setMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-lg text-base font-medium hover:bg-muted">
              {isHi ? 'यह कैसे काम करता है' : 'How It Works'}
            </Link>
            <Link to="/about" onClick={() => setMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-lg text-base font-medium hover:bg-muted">
              {isHi ? 'हमारे बारे में' : 'About'}
            </Link>
            <div className="pt-2 border-t border-border flex flex-col gap-2">
              {user ? (
                <Link to="/app" onClick={() => setMenuOpen(false)} className="flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary text-primary-foreground text-base font-medium">
                  {isHi ? 'डैशबोर्ड' : 'Dashboard'}
                </Link>
              ) : (
                <>
                  <Link to="/auth/signup" onClick={() => setMenuOpen(false)} className="flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary text-primary-foreground text-base font-medium">
                    {t('auth.signUp')}
                  </Link>
                  <Link to="/auth/signin" onClick={() => setMenuOpen(false)} className="flex items-center justify-center min-h-[44px] px-4 rounded-lg border border-border bg-card text-foreground text-base font-medium">
                    {t('auth.signIn')}
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full">{children}</main>

      <footer className="border-t border-border bg-card/50 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm sm:text-xs text-muted-foreground">
          <span>{t('methodology.stance')}</span>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/about" className="hover:text-foreground hover:underline">{isHi ? 'हमारे बारे में' : 'About'}</Link>
            <Link to="/methodology" className="hover:text-foreground hover:underline">{isHi ? 'यह कैसे काम करता है' : 'How It Works'}</Link>
            <Link to="/privacy" className="hover:text-foreground hover:underline">{isHi ? 'गोपनीयता' : 'Privacy'}</Link>
            <Link to="/terms" className="hover:text-foreground hover:underline">{isHi ? 'शर्तें' : 'Terms'}</Link>
          </div>
        </div>
      </footer>

      {showChat && <FloatingChat />}
    </div>
  );
}
