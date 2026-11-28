import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { EmptyState, SafeImage, StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { useLanguage } from '../../contexts/LanguageContext';
import { api } from '../../services/api';
import type { PublicProject } from '../../types';

export function ProjectsPage() {
  const { t, lang } = useLanguage();
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get('/public/portfolio')
      .then((res) => setProjects(res.data?.data || []))
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const set = new Set(projects.map((p) => p.category));
    return ['all', ...Array.from(set)];
  }, [projects]);

  const filtered = projects.filter((p) => {
    const matchCat = category === 'all' || p.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.technologies.some((tech) => tech.toLowerCase().includes(q));
    return matchCat && matchSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="mb-10">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#071B3A] dark:text-white mb-2">
          {t.portfolio.title}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.portfolio.subtitle}</p>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F3F6FA] dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B]">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-white dark:bg-[#1264D8] text-[#071B3A] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#071B3A] dark:hover:text-white'
              }`}
            >
              {cat === 'all' ? t.portfolio.filterAll : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm focus:outline-none focus:border-[#1264D8]"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t.portfolio.noProjects} description={t.portfolio.subtitle} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((proj) => (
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
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span>{proj.category}</span>
                  <StatusText status={proj.status} />
                </div>
                <h2 className="font-display text-lg font-bold text-[#071B3A] dark:text-white mb-2">
                  {proj.name}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4 flex-1">
                  {lang === 'so' && proj.summarySo ? proj.summarySo : proj.description}
                </p>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-4">
                  {proj.technologies.join(' · ')}
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1B3A6B] text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {proj.completionDate ? `${t.portfolio.completionLabel}: ${proj.completionDate}` : proj.projectCode}
                  </span>
                  {proj.websiteUrl && (
                    <a
                      href={proj.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#1264D8] dark:text-[#16B8E8] hover:underline"
                    >
                      <span>{t.portfolio.visitSite}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
