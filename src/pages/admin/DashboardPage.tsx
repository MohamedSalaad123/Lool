import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import { Plus, ArrowRight } from 'lucide-react';
import { TableSkeleton } from '../../components/UiPrimitives';
import { InfrastructureHealthOverview, SystemStatus } from '../../components/SystemStatus';
import { useLanguage } from '../../contexts/LanguageContext';
import { api } from '../../services/api';

const CHART_COLORS = ['#1264D8', '#16B8E8', '#FF9417', '#10B981', '#6366F1', '#64748B'];

export function DashboardPage() {
  const { t } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get('/dashboard/analytics')
      .then((res) => setData(res.data?.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-slate-200 dark:bg-[#0B2247] rounded animate-pulse" />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const kpiCards = [
    { label: t.dashboard.totalSystems, value: kpis.totalSystems ?? 0, link: '/admin/systems' },
    { label: t.dashboard.activeSystems, value: kpis.activeSystems ?? 0, link: '/admin/systems' },
    { label: t.dashboard.inDevelopment, value: kpis.inDevelopment ?? 0, link: '/admin/systems' },
    { label: t.dashboard.completedSystems, value: kpis.completedSystems ?? 0, link: '/admin/systems' },
    { label: t.dashboard.handedOver, value: kpis.handedOverSystems ?? 0, link: '/admin/handovers' },
    { label: t.dashboard.totalClients, value: kpis.totalClients ?? 0, link: '/admin/clients' },
    { label: t.dashboard.totalDomains, value: kpis.totalDomains ?? 0, link: '/admin/domains' },
    { label: t.dashboard.totalDatabases, value: kpis.totalDatabases ?? 0, link: '/admin/databases' },
    { label: t.dashboard.totalHosting, value: kpis.totalHosting ?? 0, link: '/admin/hosting' },
    { label: t.dashboard.pendingTasks, value: kpis.pendingTasks ?? 0, link: '/admin/tasks' },
  ];

  const quickActions = [
    { label: 'Add System', to: '/admin/systems?new=1' },
    { label: 'Add Client', to: '/admin/clients?new=1' },
    { label: 'Add Domain', to: '/admin/domains?new=1' },
    { label: 'Add Database', to: '/admin/databases?new=1' },
    { label: 'Add Task', to: '/admin/tasks?new=1' },
    { label: 'Add Credential', to: '/admin/vault?new=1' },
  ];

  const monthlyActivity = data?.charts?.monthlyActivity || [];
  const statusDistribution = data?.charts?.statusDistribution || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {t.dashboard.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((qa) => (
            <Link
              key={qa.label}
              to={qa.to}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] hover:border-[#1264D8] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#1264D8] dark:text-[#16B8E8]" />
              <span>{qa.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* 10 Real MongoDB KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpiCards.map((item) => (
          <Link
            key={item.label}
            to={item.link}
            className="p-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] hover:border-[#1264D8] transition-colors"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {item.label}
            </div>
            <div className="font-mono text-2xl font-bold text-[#071B3A] dark:text-white mt-1.5 tabular-nums">
              {item.value}
            </div>
          </Link>
        ))}
      </div>

      {/* Infrastructure Health & System Status Overview */}
      {data?.infrastructureHealth && (
        <InfrastructureHealthOverview health={data.infrastructureHealth} />
      )}

      {/* Interactive Recharts Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <h2 className="text-sm font-bold text-[#071B3A] dark:text-white mb-4">
            {t.dashboard.monthlyChart}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyActivity}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="#64748B" />
                <YAxis tick={{ fontSize: 11 }} stroke="#64748B" allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#071B3A',
                    borderColor: '#1B3A6B',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="systems" name="Systems Created" fill="#1264D8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#16B8E8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <h2 className="text-sm font-bold text-[#071B3A] dark:text-white mb-4">
            {t.dashboard.statusChart}
          </h2>
          {statusDistribution.length === 0 ? (
            <p className="text-xs text-slate-500 py-20 text-center">{t.common.noData}</p>
          ) : (
            <div className="h-64 w-full flex flex-col">
              <div className="flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={2}
                    >
                      {statusDistribution.map((_: any, idx: number) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mt-2">
                {statusDistribution.map((s: any, idx: number) => (
                  <span key={s.name} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span>{s.name}:</span>
                    <strong className="font-mono">{s.value}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity & Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#071B3A] dark:text-white">
              {t.dashboard.recentSystems}
            </h2>
            <Link to="/admin/systems" className="text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] inline-flex items-center gap-1">
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#132F5C]">
            {(data?.recentSystems || []).map((sys: any) => (
              <Link
                key={sys._id}
                to={`/admin/systems/${sys._id}`}
                className="py-3 flex items-center justify-between gap-3 hover:opacity-80 transition-opacity"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{sys.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {sys.projectCode} · {sys.category}
                  </div>
                </div>
                <SystemStatus status={sys.status} showHealthState />
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#071B3A] dark:text-white">
              {t.dashboard.auditActivity}
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#132F5C] max-h-72 overflow-y-auto">
            {(data?.recentActivities || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">{t.common.noData}</p>
            ) : (
              (data?.recentActivities || []).map((act: any) => (
                <div key={act._id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-[#071B3A] dark:text-white">{act.actorName}</span>{' '}
                    <span className="text-slate-600 dark:text-slate-300">{act.action}</span>
                    {act.entityName && (
                      <span className="text-slate-500 dark:text-slate-400"> · {act.entityName}</span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {String(act.createdAt || '').slice(0, 10)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
