import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  Layers,
  Lock,
  Palette,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

type TechCategory = 'all' | 'frontend' | 'backend' | 'database' | 'security';

interface TechItem {
  id: string;
  name: string;
  category: Exclude<TechCategory, 'all'>;
  specCode: string;
  accent: 'blue' | 'cyan' | 'orange';
  icon: React.ComponentType<{ className?: string }>;
  summaryEn: string;
  summarySo: string;
  roleEn: string;
  roleSo: string;
  standardEn: string;
  standardSo: string;
}

const TECH_STACK: TechItem[] = [
  {
    id: 'react-ts',
    name: 'React & TypeScript',
    category: 'frontend',
    specCode: 'UI · STRICT TSX',
    accent: 'cyan',
    icon: Code2,
    summaryEn: 'Modular, strictly typed user interfaces engineered for fast interactive dashboards and public portals.',
    summarySo: 'Waji-galin qaabeysan oo ku dhisan noocyo adag (TypeScript), loogu talagalay dashboard-yo degdeg ah.',
    roleEn: 'Component architecture, state isolation, and responsive bilingual client rendering.',
    roleSo: 'Dhismaha qaybaha nidaamka, maamulka xogta shaashadda, iyo taageerada labada luuqadood.',
    standardEn: 'Strict TypeScript compilation · Zero runtime type drift',
    standardSo: 'Hubin buuxda oo TypeScript ah · Khaladaad la’aan xilliga shaqada',
  },
  {
    id: 'node-express',
    name: 'Node.js & Express',
    category: 'backend',
    specCode: 'API · REST + RBAC',
    accent: 'blue',
    icon: Server,
    summaryEn: 'High-throughput REST services with tiered rate limiting, origin validation, and role-governed routes.',
    summarySo: 'Adeegyo REST API oo xawaare sare leh, xakameynaya codsiyada iyo rukhsadaha isticmaalaha.',
    roleEn: 'API gateway, session rotation, audit logging, and operational workflow orchestration.',
    roleSo: 'Maamulka API-ga, wareegga fadhiyada sugan, diiwaanka hawlaha, iyo isku xirka nidaamka.',
    standardEn: 'HttpOnly rotating tokens · Audited API endpoints',
    standardSo: 'Kuki-yada sugan ee HttpOnly · Kormeero amni oo joogto ah',
  },
  {
    id: 'mongodb-atlas',
    name: 'MongoDB Atlas',
    category: 'database',
    specCode: 'NOSQL · REPLICA',
    accent: 'cyan',
    icon: Database,
    summaryEn: 'Schema-validated document storage built for multi-tenant systems, portfolios, and encrypted records.',
    summarySo: 'Kaydinta dukumeentiyada xogta oo qaabeysan, ku habboon nidaamyada ganacsiga iyo kaydka sirta.',
    roleEn: 'Flexible system schemas, project portfolios, handover records, and audit trails.',
    roleSo: 'Qaabeynta xogta mashaariicda, diiwaanka wareejinta, iyo kaydinta raad-raaca hawlaha.',
    standardEn: 'Indexed queries · Automated verified JSON backups',
    standardSo: 'Raadin degdeg ah · Nuqullo kayd oo la xaqiijiyey',
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    category: 'database',
    specCode: 'RDBMS · ACID',
    accent: 'blue',
    icon: Layers,
    summaryEn: 'Relational transactional precision for enterprise inventory ledgers, billing, and financial audits.',
    summarySo: 'Xog-kaydiye xiriireed oo sugan oo loogu talagalay xisaabaadka maaliyadda iyo bakhaarrada.',
    roleEn: 'Normalized financial ledgers, strict foreign-key integrity, and reporting queries.',
    roleSo: 'Xisaabaad sax ah, isku xirka miisaska xogta, iyo warbixinnada maaliyadeed.',
    standardEn: 'ACID compliance · Normalized relational integrity',
    standardSo: 'Is-waafaqidda ACID · Sugnaanta xiriirka xogta',
  },
  {
    id: 'tailwind-css',
    name: 'Tailwind CSS',
    category: 'frontend',
    specCode: 'DESIGN · V4 TOKENS',
    accent: 'cyan',
    icon: Palette,
    summaryEn: 'Token-driven design system delivering synchronized Light and Dark themes across every viewport.',
    summarySo: 'Naqshad casri ah oo si siman ugu shaqeysa muuqaalka Iftiin iyo Madow ee shaashad kasta.',
    roleEn: 'Mobile-first grids, WCAG AA contrast tokens, and smooth theme transitions.',
    roleSo: 'Qaab-dhismeed ku habboon mobaylka, midabbo muuqda, iyo isbeddel muuqaal oo jilicsan.',
    standardEn: 'Consistent brand tokens · Mobile-first responsiveness',
    standardSo: 'Midabbo isku mid ah · La qabsiga dhammaan shaashadaha',
  },
  {
    id: 'aes-vault',
    name: 'AES-256-GCM Vault',
    category: 'security',
    specCode: 'CRYPTO · 256-BIT',
    accent: 'orange',
    icon: Lock,
    summaryEn: 'Authenticated encryption with scrypt key derivation and TOTP 2FA protecting every stored credential.',
    summarySo: 'Sirta AES-256-GCM iyo xaqiijinta TOTP 2FA oo ilaaliya furayaasha iyo xogta xasaasiga ah.',
    roleEn: 'Envelope-protected credential storage, short-lived unlock sessions, and key backups.',
    roleSo: 'Kaydinta furayaasha la siray, furitaan waqti xaddidan leh, iyo badbaadinta furaha.',
    standardEn: 'Authenticated AEAD cipher · Zero plaintext secrets',
    standardSo: 'Sirta AEAD oo la xaqiijiyey · Xog aan furfurneyn',
  },
];

const ACCENT_STYLES: Record<
  TechItem['accent'],
  {
    iconBox: string;
    activeBorder: string;
    topStripe: string;
    specText: string;
  }
> = {
  blue: {
    iconBox:
      'bg-[#1264D8]/10 text-[#1264D8] border-[#1264D8]/25 dark:bg-[#1264D8]/20 dark:text-[#60A5FA] dark:border-[#1264D8]/40',
    activeBorder: 'border-[#1264D8] dark:border-[#16B8E8] ring-1 ring-[#1264D8]/25 dark:ring-[#16B8E8]/30',
    topStripe: 'bg-[#1264D8]',
    specText: 'text-[#1264D8] dark:text-[#16B8E8]',
  },
  cyan: {
    iconBox:
      'bg-[#16B8E8]/12 text-[#0B87AD] border-[#16B8E8]/30 dark:bg-[#16B8E8]/15 dark:text-[#16B8E8] dark:border-[#16B8E8]/35',
    activeBorder: 'border-[#1264D8] dark:border-[#16B8E8] ring-1 ring-[#1264D8]/25 dark:ring-[#16B8E8]/30',
    topStripe: 'bg-[#16B8E8]',
    specText: 'text-[#0B87AD] dark:text-[#16B8E8]',
  },
  orange: {
    iconBox:
      'bg-[#FF9417]/12 text-[#C26400] border-[#FF9417]/30 dark:bg-[#FF9417]/15 dark:text-[#FF9417] dark:border-[#FF9417]/35',
    activeBorder: 'border-[#FF9417] dark:border-[#FF9417] ring-1 ring-[#FF9417]/25 dark:ring-[#FF9417]/30',
    topStripe: 'bg-[#FF9417]',
    specText: 'text-[#C26400] dark:text-[#FF9417]',
  },
};

export function TechnologiesShowcase() {
  const { t, lang } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<TechCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(TECH_STACK[0].id);

  const filterOptions: { key: TechCategory; label: string }[] = [
    { key: 'all', label: t.techShowcase.filters.all },
    { key: 'frontend', label: t.techShowcase.filters.frontend },
    { key: 'backend', label: t.techShowcase.filters.backend },
    { key: 'database', label: t.techShowcase.filters.database },
    { key: 'security', label: t.techShowcase.filters.security },
  ];

  const visibleTech = useMemo(() => {
    if (activeCategory === 'all') return TECH_STACK;
    return TECH_STACK.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  const activeTech = useMemo(() => {
    const matchedInView = visibleTech.find((item) => item.id === selectedId);
    return matchedInView || visibleTech[0] || TECH_STACK[0];
  }, [visibleTech, selectedId]);

  const handleCategoryChange = (cat: TechCategory) => {
    setActiveCategory(cat);
    const nextList = cat === 'all' ? TECH_STACK : TECH_STACK.filter((item) => item.category === cat);
    if (nextList.length > 0 && !nextList.some((item) => item.id === selectedId)) {
      setSelectedId(nextList[0].id);
    }
  };

  const ActiveIcon = activeTech.icon;
  const activeStyle = ACCENT_STYLES[activeTech.accent];

  return (
    <section className="py-16 lg:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Header + Interactive Layer Filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1264D8] dark:text-[#16B8E8] mb-2">
            <Cpu className="w-3.5 h-3.5" />
            <span>{t.techShowcase.eyebrow}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#071B3A] dark:text-white tracking-tight mb-2">
            {t.techShowcase.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.techShowcase.subtitle}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={t.nav.technologies}
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#0B2247]"
        >
          {filterOptions.map((opt) => {
            const isActive = activeCategory === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleCategoryChange(opt.key)}
                className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#071B3A] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="loolTechFilterTab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#1264D8] shadow-sm"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Split Workspace: Stack Cards + Live Spec Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-12 items-stretch">
        <motion.div layout className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AnimatePresence mode="popLayout">
            {visibleTech.map((tech) => {
              const Icon = tech.icon;
              const style = ACCENT_STYLES[tech.accent];
              const isSelected = activeTech.id === tech.id;

              return (
                <motion.button
                  layout
                  key={tech.id}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setSelectedId(tech.id)}
                  aria-pressed={isSelected}
                  className={`group relative text-left rounded-xl border p-5 bg-white dark:bg-[#0B2247] transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between overflow-hidden ${
                    isSelected
                      ? style.activeBorder
                      : 'border-slate-200 dark:border-[#1B3A6B] hover:border-[#1264D8]/60 dark:hover:border-[#16B8E8]/60'
                  }`}
                >
                  <span
                    className={`absolute top-0 left-0 right-0 h-0.5 transition-opacity duration-200 ${style.topStripe} ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-70'
                    }`}
                  />

                  <div>
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div
                        className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${style.iconBox}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className={`font-mono text-[11px] font-semibold tracking-wider ${style.specText}`}>
                        {tech.specCode}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-[#071B3A] dark:text-white mb-1.5 flex items-center justify-between gap-2">
                      <span>{tech.name}</span>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isSelected
                            ? 'text-[#1264D8] dark:text-[#16B8E8] translate-x-0.5'
                            : 'text-slate-400 opacity-0 group-hover:opacity-100'
                        }`}
                      />
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lang === 'so' ? tech.summarySo : tech.summaryEn}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </motion.div>

        {/* Live Architecture Specification Panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#081F44] p-6 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTech.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1B3A6B]">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.techShowcase.inspectorLabel}
                </span>
                <span className={`font-mono text-[11px] font-semibold ${activeStyle.specText}`}>
                  {activeTech.specCode}
                </span>
              </div>

              <div className="flex items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${activeStyle.iconBox}`}
                >
                  <ActiveIcon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#071B3A] dark:text-white">
                    {activeTech.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    {t.techShowcase.filters[activeTech.category]}
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="p-3.5 rounded-lg bg-white dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    {t.techShowcase.roleLabel}
                  </div>
                  <p className="text-xs text-[#071B3A] dark:text-slate-200 leading-relaxed">
                    {lang === 'so' ? activeTech.roleSo : activeTech.roleEn}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-white dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    {t.techShowcase.standardLabel}
                  </div>
                  <div className="flex items-start gap-2 text-xs font-mono text-[#071B3A] dark:text-[#16B8E8] leading-relaxed">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#1264D8] dark:text-[#16B8E8] mt-0.5" />
                    <span>{lang === 'so' ? activeTech.standardSo : activeTech.standardEn}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="pt-5 mt-5 border-t border-slate-200 dark:border-[#1B3A6B] flex items-center justify-between text-xs">
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {String(visibleTech.findIndex((i) => i.id === activeTech.id) + 1).padStart(2, '0')} /{' '}
              {String(visibleTech.length).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-1.5">
              {TECH_STACK.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.name}
                  onClick={() => {
                    setActiveCategory('all');
                    setSelectedId(item.id);
                  }}
                  className={`h-1.5 rounded-sm transition-all ${
                    activeTech.id === item.id
                      ? 'w-5 bg-[#1264D8] dark:bg-[#16B8E8]'
                      : 'w-2 bg-slate-300 dark:bg-[#1B3A6B] hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Architectural Final CTA Panel */}
      <div className="relative overflow-hidden rounded-2xl border border-[#1B3A6B] bg-[#071B3A] text-white p-8 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 65% 80% at 95% 15%, rgba(22, 184, 232, 0.25), transparent 65%), linear-gradient(to right, rgba(22, 184, 232, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(22, 184, 232, 0.08) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 32px 32px, 32px 32px',
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold text-[#16B8E8] mb-2">
              {lang === 'so' ? t.brand.sloganSo : t.brand.slogan}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-white mb-2">
              {t.techShowcase.ctaTitle}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {t.techShowcase.ctaDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1264D8] hover:bg-[#16B8E8] hover:text-[#071B3A] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>{t.hero.ctaContact}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#1B3A6B] bg-[#0B2247] hover:bg-[#0E2954] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>{t.hero.ctaProjects}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
