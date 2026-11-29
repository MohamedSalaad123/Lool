import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Server, KeyRound, Users, CheckSquare, Globe, Cloud,
  Database, Kanban, FileText, Wallet, Bell, HardDriveDownload, Settings,
  LogOut, Search, Moon, Sun, Menu, X, ExternalLink,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { GlobalSearchModal } from '../components/GlobalSearchModal';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { api } from '../services/api';

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    api.get('/notifications')
      .then((res) => {
        const list = res.data?.data || [];
        setUnreadCount(list.filter((n: any) => !n.isRead).length);
      })
      .catch(() => {});
  }, [location.pathname]);

  const can = (perm: string) => {
    if (!user) return false;
    if (user.role === 'Super Admin' || user.permissions.includes('all')) return true;
    return user.permissions.includes(perm);
  };

  const navItems = [
    { label: t.sidebar.overview, to: '/admin', icon: LayoutDashboard, perm: 'dashboard', exact: true },
    { label: t.sidebar.systems, to: '/admin/systems', icon: Server, perm: 'systems' },
    { label: t.sidebar.vault, to: '/admin/vault', icon: KeyRound, perm: 'vault' },
    { label: t.sidebar.clients, to: '/admin/clients', icon: Users, perm: 'clients' },
    { label: t.sidebar.handovers, to: '/admin/handovers', icon: CheckSquare, perm: 'handovers' },
    { label: t.sidebar.domains, to: '/admin/domains', icon: Globe, perm: 'domains' },
    { label: t.sidebar.hosting, to: '/admin/hosting', icon: Cloud, perm: 'hosting' },
    { label: t.sidebar.databases, to: '/admin/databases', icon: Database, perm: 'databases' },
    { label: t.sidebar.tasks, to: '/admin/tasks', icon: Kanban, perm: 'tasks' },
    { label: t.sidebar.documents, to: '/admin/documents', icon: FileText, perm: 'documents' },
    { label: t.sidebar.finance, to: '/admin/finance', icon: Wallet, perm: 'finance' },
    { label: t.sidebar.notifications, to: '/admin/notifications', icon: Bell, perm: 'dashboard', badge: unreadCount },
    { label: t.sidebar.backups, to: '/admin/backups', icon: HardDriveDownload, perm: 'backups' },
    { label: t.sidebar.settings, to: '/admin/settings', icon: Settings, perm: 'dashboard' },
  ].filter((item) => item.perm === 'dashboard' || can(item.perm));

  const currentNav = navItems.find((i) => (i.exact ? location.pathname === i.to : location.pathname.startsWith(i.to)));

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex lool-tech-canvas-workspace text-[#071B3A] dark:text-[#F3F6FA]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-[#071B3A]/60 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#071B3A] text-white border-r border-[#132F5C] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#132F5C]">
          <Link to="/admin" onClick={() => setSidebarOpen(false)}>
            <BrandLogo variant="main" surface="dark" size="sm" />
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1264D8] text-white'
                      : 'text-slate-300 hover:bg-[#0E2954] hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#FF9417] text-[#071B3A] font-bold">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#132F5C] space-y-1.5">
          <Link
            to="/"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-[#0E2954] hover:text-white transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>{t.sidebar.publicSite}</span>
          </Link>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{t.sidebar.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-16 bg-white dark:bg-[#0B2247] border-b border-slate-200 dark:border-[#1B3A6B] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-[#071B3A] dark:text-white truncate">
              LOOL Workspace / {currentNav?.label || t.sidebar.overview}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#071B3A] text-xs text-slate-600 dark:text-slate-300 hover:border-[#1264D8] transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.common.search}</span>
              <span className="hidden md:inline font-mono text-[11px] opacity-70">⌘K</span>
            </button>

            <button
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-xs font-semibold hover:bg-[#F3F6FA] dark:hover:bg-[#132F5C] transition-colors whitespace-nowrap"
            >
              {lang === 'en' ? 'SO' : 'EN'}
            </button>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] hover:bg-[#F3F6FA] dark:hover:bg-[#132F5C] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#FF9417]" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/admin/notifications"
              className="relative p-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] hover:bg-[#F3F6FA] dark:hover:bg-[#132F5C] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-4 h-4 rounded-full bg-[#FF9417] text-[#071B3A] text-[10px] font-bold flex items-center justify-center font-mono">
                  {unreadCount}
                </span>
              )}
            </Link>

            <div className="hidden sm:flex flex-col items-end pl-2 border-l border-slate-200 dark:border-[#1B3A6B]">
              <span className="text-xs font-bold text-[#071B3A] dark:text-white leading-tight truncate max-w-[140px]">
                {user?.fullName}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                {user?.role}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
