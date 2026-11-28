import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, X } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

interface SearchResult {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  link: string;
}

export function GlobalSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get('/search', { params: { q: trimmed } });
        setResults(res.data?.data || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-[#071B3A]/60 backdrop-blur-xs px-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#1B3A6B]">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.globalSearchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[#071B3A] dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            aria-label="Close global search"
            className="p-1 text-slate-400 hover:text-[#071B3A] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-[#132F5C]">
          {loading && <p className="p-6 text-sm text-slate-500 text-center">{t.common.loading}</p>}
          {!loading && query.trim().length >= 2 && results.length === 0 && (
            <p className="p-6 text-sm text-slate-500 text-center">{t.common.noData}</p>
          )}
          {!loading && query.trim().length < 2 && (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
              Type at least 2 characters to search systems, clients, domains, hosting, databases, tasks, and documents.
            </p>
          )}
          {results.map((item) => (
            <button
              key={`${item.type}-${item.id}`}
              onClick={() => {
                onClose();
                navigate(item.link);
              }}
              className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-[#F3F6FA] dark:hover:bg-[#132F5C] transition-colors"
            >
              <div>
                <div className="text-sm font-semibold text-[#071B3A] dark:text-white">{item.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {item.type} · {item.subtitle}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
