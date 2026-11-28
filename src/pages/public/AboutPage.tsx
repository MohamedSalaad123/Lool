import React from 'react';
import { SafeImage } from '../../components/UiPrimitives';
import { useLanguage } from '../../contexts/LanguageContext';

export function AboutPage() {
  const { t } = useLanguage();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] mb-2">
            {t.about.subtitle}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#071B3A] dark:text-white mb-5">
            {t.about.title}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.intro}
          </p>
        </div>
        <div className="lg:col-span-6">
          <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1B3A6B]">
            <SafeImage
              src="/src/assets/images/about_engineering_team_1795871028597.jpg"
              alt="LOOL Technology Center Engineering Architecture Review"
              fallbackTitle="LOOL Engineering Team"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-8 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#0B2247]">
          <h2 className="font-display text-xl font-bold text-[#071B3A] dark:text-white mb-3">
            {t.about.visionTitle}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.visionBody}
          </p>
        </div>
        <div className="p-8 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#0B2247]">
          <h2 className="font-display text-xl font-bold text-[#071B3A] dark:text-white mb-3">
            {t.about.missionTitle}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.missionBody}
          </p>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-[#1B3A6B] pt-10">
        <h2 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white mb-6">
          {t.about.valuesTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {t.about.values.map((val, i) => (
            <div key={val} className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B]">
              <span className="font-mono text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] block mb-1">
                {String(i + 1).padStart(2, '0')}.
              </span>
              <p className="text-sm font-medium text-[#071B3A] dark:text-slate-200">{val}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
