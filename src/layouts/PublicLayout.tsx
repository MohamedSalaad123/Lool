import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X, Globe } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';

export function PublicLayout() {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useLanguage();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const navLinks = [
    { label: t.nav.home, to: '/' },
    { label: t.nav.about, to: '/about' },
    { label: t.nav.services, to: '/services' },
    { label: t.nav.projects, to: '/projects' },
    { label: t.nav.contact, to: '/contact' },
  ];

  return (
    <div className="min-h-screen flex flex-col lool-tech-canvas text-[#071B3A] dark:text-[#F3F6FA] transition-colors duration-200">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-[#1B3A6B] bg-white/95 dark:bg-[#071B3A]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo variant="main" size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navLinks.map((link) => {
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#1264D8] dark:hover:text-[#16B8E8] ${
                    active ? 'text-[#1264D8] dark:text-[#16B8E8] font-semibold' : ''
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={toggleLang}
              aria-label="Toggle language"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-[#1B3A6B] text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FA] dark:hover:bg-[#0E2954] transition-colors whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[#1264D8] dark:text-[#16B8E8]" />
              <span>{lang === 'en' ? 'SO' : 'EN'}</span>
            </button>

            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.common.themeLight : t.common.themeDark}
              className="p-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FA] dark:hover:bg-[#0E2954] transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#FF9417]" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to={user ? '/admin' : '/login'}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {user ? t.nav.dashboard : t.nav.login}
            </Link>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] px-4 py-4 space-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FA] dark:hover:bg-[#0E2954]"
              >
                {link.label}
              </Link>
            ))}
            <Link
              to={user ? '/admin' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="block text-center mt-2 px-4 py-2.5 rounded-lg bg-[#1264D8] text-white text-sm font-semibold"
            >
              {user ? t.nav.dashboard : t.nav.login}
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#05142C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <BrandLogo variant="main" size="md" />
            <p className="text-sm font-semibold text-[#1264D8] dark:text-[#16B8E8]">
              {lang === 'so' ? t.brand.sloganSo : t.brand.slogan}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              {t.hero.description}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#071B3A] dark:text-white mb-3">{t.nav.services}</h4>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li><Link to="/services" className="hover:text-[#1264D8] dark:hover:text-[#16B8E8]">{t.services.items[0].title}</Link></li>
              <li><Link to="/services" className="hover:text-[#1264D8] dark:hover:text-[#16B8E8]">{t.services.items[3].title}</Link></li>
              <li><Link to="/services" className="hover:text-[#1264D8] dark:hover:text-[#16B8E8]">{t.services.items[4].title}</Link></li>
              <li><Link to="/projects" className="hover:text-[#1264D8] dark:hover:text-[#16B8E8]">{t.nav.projects}</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#071B3A] dark:text-white mb-3">{t.nav.contact}</h4>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>contact@looltech.so</li>
              <li className="font-mono">+252 61 500 0000</li>
              <li>KM4 Tech Corridor, Mogadishu</li>
              <li><Link to="/login" className="text-[#1264D8] dark:text-[#16B8E8] font-medium hover:underline">{t.nav.login}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-[#1B3A6B] py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} {t.brand.name}</span>
          <span>{t.brand.sloganSo}</span>
        </div>
      </footer>
    </div>
  );
}
