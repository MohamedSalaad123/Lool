import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, ShieldCheck } from 'lucide-react';
import { SafeImage } from '../../components/UiPrimitives';
import { TechnologiesShowcase } from '../../components/TechnologiesShowcase';
import { useLanguage } from '../../contexts/LanguageContext';
import { api } from '../../services/api';
import type { PublicProject } from '../../types';

export function HomePage() {
  const { t, lang } = useLanguage();
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [stats, setStats] = useState({ totalSystems: 3, liveSystems: 3, clientOrganizations: 3 });

  useEffect(() => {
    api.get('/public/portfolio').then((res) => setProjects(res.data?.data || [])).catch(() => {});
    api.get('/public/stats').then((res) => {
      if (res.data?.data) setStats(res.data.data);
    }).catch(() => {});
  }, []);

  return (
    <div>
      {/* Hero Split Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-[#1264D8] dark:text-[#16B8E8] mb-3">
              {lang === 'so' ? t.brand.sloganSo : t.brand.slogan}
            </p>
            <h1
              className="font-display font-extrabold tracking-tight text-[#071B3A] dark:text-white leading-[1.08] mb-5"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
            >
              {t.hero.heading}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
              {t.hero.description}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>{t.hero.ctaProjects}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-slate-300 dark:border-[#1B3A6B] text-[#071B3A] dark:text-white hover:bg-[#F3F6FA] dark:hover:bg-[#0E2954] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>{t.hero.ctaContact}</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1B3A6B] bg-[#071B3A]">
              <SafeImage
                src="/src/assets/images/hero_tech_hub_1795871027867.jpg"
                alt="LOOL Technology Center Engineering Studio"
                fallbackTitle="LOOL TECHNOLOGY CENTER"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column DB-backed statistics bar */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-[#1B3A6B] rounded-xl bg-[#F3F6FA] dark:bg-[#0B2247] divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#1B3A6B]">
          <div className="p-6">
            <div className="font-mono text-2xl sm:text-3xl font-bold text-[#071B3A] dark:text-white tabular-nums">
              {stats.totalSystems}
            </div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">
              {t.hero.statSystems}
            </div>
          </div>
          <div className="p-6">
            <div className="font-mono text-2xl sm:text-3xl font-bold text-[#1264D8] dark:text-[#16B8E8] tabular-nums">
              {stats.liveSystems}
            </div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">
              {t.hero.statLive}
            </div>
          </div>
          <div className="p-6">
            <div className="font-mono text-2xl sm:text-3xl font-bold text-[#071B3A] dark:text-white tabular-nums">
              {stats.clientOrganizations}
            </div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">
              {t.hero.statClients}
            </div>
          </div>
          <div className="p-6">
            <div className="font-mono text-2xl sm:text-3xl font-bold text-[#FF9417] tabular-nums">
              AES-256
            </div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">
              {t.hero.statUptime}
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Section */}
      <section className="border-t border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA]/60 dark:bg-[#05142C]/70 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] mb-2">
                {t.services.subtitle}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#071B3A] dark:text-white">
                {t.services.title}
              </h2>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1264D8] dark:text-[#16B8E8] hover:underline whitespace-nowrap"
            >
              <span>{t.nav.services}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {t.services.items.slice(0, 6).map((srv, idx) => (
              <div
                key={srv.title}
                className={`p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] ${
                  idx === 0 || idx === 3 ? 'md:col-span-2' : 'md:col-span-1'
                }`}
              >
                <div className="font-mono text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] mb-2">
                  {String(idx + 1).padStart(2, '0')}.
                </div>
                <h3 className="font-display text-lg font-bold text-[#071B3A] dark:text-white mb-2">
                  {srv.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {srv.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Public Projects */}
      <section className="py-16 lg:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#071B3A] dark:text-white mb-2">
              {t.portfolio.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.portfolio.subtitle}</p>
          </div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1264D8] dark:text-[#16B8E8] hover:underline whitespace-nowrap"
          >
            <span>{t.hero.ctaProjects}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {projects.slice(0, 3).map((proj) => (
            <article
              key={proj._id}
              className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200 dark:border-[#1B3A6B]">
                <SafeImage
                  src={proj.screenshotUrl}
                  alt={proj.name}
                  fallbackTitle={proj.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span>{proj.category}</span>
                  {proj.completionDate && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">{proj.completionDate}</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-lg font-bold text-[#071B3A] dark:text-white mb-2">
                  {proj.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4 flex-1">
                  {lang === 'so' && proj.summarySo ? proj.summarySo : proj.description}
                </p>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-4">
                  {proj.technologies.join(' · ')}
                </div>
                {proj.websiteUrl && (
                  <a
                    href={proj.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] hover:underline"
                  >
                    <span>{t.portfolio.visitSite}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Why Choose Us & Testimonials */}
      <section className="border-t border-slate-200 dark:border-[#1B3A6B] bg-[#071B3A] text-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{t.whyUs.title}</h2>
            <div className="space-y-5">
              {t.whyUs.points.map((pt, i) => (
                <div key={pt.title} className="pb-5 border-b border-[#1B3A6B] last:border-b-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#16B8E8] mb-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{String(i + 1).padStart(2, '0')}. {pt.title}</span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{pt.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{t.testimonials.title}</h2>
            <div className="space-y-5">
              {t.testimonials.items.map((item) => (
                <blockquote
                  key={item.name}
                  className="p-6 rounded-xl border border-[#1B3A6B] bg-[#0B2247]"
                >
                  <p className="text-sm text-slate-200 leading-relaxed mb-4">"{item.quote}"</p>
                  <footer className="text-xs text-slate-400">
                    <strong className="text-white font-semibold">{item.name}</strong> · {item.role}, {item.org}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Technologies & Final CTA */}
      <TechnologiesShowcase />
    </div>
  );
}
