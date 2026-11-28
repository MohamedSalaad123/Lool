import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

export function ServicesPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="max-w-2xl mb-12">
        <p className="text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] mb-2">
          {t.services.subtitle}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#071B3A] dark:text-white mb-4">
          {t.services.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-12">
        {t.services.items.map((srv, idx) => (
          <div
            key={srv.title}
            className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]"
          >
            <div className="font-mono text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] mb-2">
              {String(idx + 1).padStart(2, '0')}.
            </div>
            <h2 className="font-display text-lg font-bold text-[#071B3A] dark:text-white mb-2">
              {srv.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {srv.desc}
            </p>
          </div>
        ))}
      </div>

      <div className="p-8 rounded-2xl bg-[#071B3A] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <h3 className="font-display text-xl font-bold mb-1">{t.contact.title}</h3>
          <p className="text-sm text-slate-300">{t.contact.subtitle}</p>
        </div>
        <Link
          to="/contact"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <span>{t.hero.ctaContact}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
