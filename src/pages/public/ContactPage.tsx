import React, { useState } from 'react';
import { Mail, MapPin, MessageSquare, Send } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';

export function ContactPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
    websiteHoneypot: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/public/contact', form);
      setSent(true);
      showToast(t.contact.success, 'success');
      setForm({ name: '', email: '', phone: '', subject: '', message: '', websiteHoneypot: '' });
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Unable to send message.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#071B3A] dark:text-white">
            {t.contact.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.contact.subtitle}
          </p>

          <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-[#1B3A6B]">
            <div className="flex items-start gap-3">
              <MessageSquare className="w-5 h-5 text-[#1264D8] dark:text-[#16B8E8] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t.contact.whatsappLabel}
                </div>
                <a
                  href="https://wa.me/252615000000"
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-mono font-semibold text-[#071B3A] dark:text-white hover:underline"
                >
                  +252 61 500 0000
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#1264D8] dark:text-[#16B8E8] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t.contact.emailLabel}
                </div>
                <a
                  href="mailto:contact@looltech.so"
                  className="text-sm font-semibold text-[#071B3A] dark:text-white hover:underline"
                >
                  contact@looltech.so
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#1264D8] dark:text-[#16B8E8] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t.contact.locationLabel}
                </div>
                <p className="text-sm font-medium text-[#071B3A] dark:text-white">
                  KM4 Tech Corridor, Mogadishu
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#0B2247] space-y-5"
          >
            {/* Hidden spam protection honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={form.websiteHoneypot}
              onChange={(e) => setForm({ ...form, websiteHoneypot: e.target.value })}
              className="hidden"
              aria-hidden="true"
            />

            {sent && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200">
                {t.contact.success}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">{t.contact.name} *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">{t.contact.email} *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">{t.contact.phone}</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">{t.contact.subject} *</label>
                <input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t.contact.message} *</label>
              <textarea
                required
                rows={5}
                minLength={10}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm focus:outline-none focus:border-[#1264D8]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? t.contact.sending : t.contact.send}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
