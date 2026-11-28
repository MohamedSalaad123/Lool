import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Globe,
  Layers,
  Server,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { SystemItem } from '../types';

export type HealthTier = 'operational' | 'maintenance' | 'degraded' | 'inactive';

export interface LayerHealthCounts {
  total: number;
  operational: number;
  maintenance: number;
  critical: number;
  archived: number;
}

export interface InfrastructureHealthSummary {
  systems: LayerHealthCounts;
  domains: LayerHealthCounts;
  hosting: LayerHealthCounts;
  databases: LayerHealthCounts;
}

export function getHealthTier(status: string): HealthTier {
  const lower = String(status || '').trim().toLowerCase();
  if (
    [
      'live',
      'active',
      'healthy',
      'operational',
      'online',
      'handed over',
      'verified',
      'completed',
      'confirmed by client',
    ].includes(lower)
  ) {
    return 'operational';
  }
  if (
    [
      'maintenance',
      'planning',
      'development',
      'testing',
      'ready for delivery',
      'ready for handover',
      'in progress',
      'review',
      'expiring soon',
      'backup due',
      'pending',
      'scheduled',
    ].includes(lower)
  ) {
    return 'maintenance';
  }
  if (['expired', 'critical', 'suspended', 'failed', 'overdue', 'offline', 'degraded', 'down'].includes(lower)) {
    return 'degraded';
  }
  return 'inactive';
}

const TIER_STYLES: Record<
  HealthTier,
  {
    container: string;
    inlineText: string;
    indicator: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  operational: {
    container:
      'bg-emerald-50 border-emerald-200/90 text-emerald-800 dark:bg-emerald-500/12 dark:border-emerald-500/30 dark:text-emerald-300',
    inlineText: 'text-emerald-700 dark:text-emerald-400',
    indicator: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  maintenance: {
    container:
      'bg-amber-50 border-amber-300/80 text-amber-800 dark:bg-amber-500/12 dark:border-amber-500/35 dark:text-amber-300',
    inlineText: 'text-amber-700 dark:text-amber-400',
    indicator: 'bg-amber-400',
    icon: Wrench,
  },
  degraded: {
    container:
      'bg-red-50 border-red-200/90 text-red-800 dark:bg-red-500/12 dark:border-red-500/35 dark:text-red-300',
    inlineText: 'text-red-600 dark:text-red-400',
    indicator: 'bg-red-500',
    icon: AlertTriangle,
  },
  inactive: {
    container:
      'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-300',
    inlineText: 'text-slate-500 dark:text-slate-400',
    indicator: 'bg-slate-400',
    icon: Archive,
  },
};

export function SystemStatus({
  status,
  variant = 'badge',
  showHealthState = false,
  size = 'sm',
  className = '',
}: {
  status: string;
  variant?: 'badge' | 'inline';
  showHealthState?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { t } = useLanguage();
  const tier = getHealthTier(status);
  const style = TIER_STYLES[tier];
  const Icon = style.icon;

  const tierLabel =
    tier === 'operational'
      ? t.systemStatus.operational
      : tier === 'maintenance'
      ? t.systemStatus.maintenance
      : tier === 'degraded'
      ? t.systemStatus.degraded
      : t.systemStatus.inactive;

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
          size === 'md' ? 'text-sm' : 'text-xs'
        } ${style.inlineText} ${className}`}
      >
        <span className={`w-2 h-2 rounded-xs shrink-0 ${style.indicator}`} aria-hidden="true" />
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap ${
        size === 'md' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-xs'
      } ${style.container} ${className}`}
      title={`${status} — ${tierLabel}`}
    >
      <span className={`w-2 h-2 rounded-xs shrink-0 ${style.indicator}`} aria-hidden="true" />
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
      {showHealthState && status.toLowerCase() !== tierLabel.toLowerCase() && (
        <span className="opacity-75 font-normal hidden sm:inline">· {tierLabel}</span>
      )}
    </span>
  );
}

function deriveLayerDisplayStatus(counts: LayerHealthCounts): string {
  if (counts.total === 0) return 'Operational';
  if (counts.critical > 0) return 'Critical';
  if (counts.maintenance > 0) return 'Maintenance';
  if (counts.operational > 0) return 'Operational';
  return 'Archived';
}

export function InfrastructureHealthOverview({
  health,
}: {
  health: InfrastructureHealthSummary;
}) {
  const { t } = useLanguage();

  const layers: Array<{
    key: keyof InfrastructureHealthSummary;
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    counts: LayerHealthCounts;
  }> = [
    {
      key: 'systems',
      label: t.systemStatus.systemsLayer,
      to: '/admin/systems',
      icon: Layers,
      counts: health.systems,
    },
    {
      key: 'domains',
      label: t.systemStatus.domainsLayer,
      to: '/admin/domains',
      icon: Globe,
      counts: health.domains,
    },
    {
      key: 'hosting',
      label: t.systemStatus.hostingLayer,
      to: '/admin/hosting',
      icon: Server,
      counts: health.hosting,
    },
    {
      key: 'databases',
      label: t.systemStatus.databasesLayer,
      to: '/admin/databases',
      icon: Database,
      counts: health.databases,
    },
  ];

  const totals = layers.reduce(
    (acc, layer) => ({
      total: acc.total + layer.counts.total,
      operational: acc.operational + layer.counts.operational,
      maintenance: acc.maintenance + layer.counts.maintenance,
      critical: acc.critical + layer.counts.critical,
      archived: acc.archived + layer.counts.archived,
    }),
    { total: 0, operational: 0, maintenance: 0, critical: 0, archived: 0 }
  );

  const overallStatus = deriveLayerDisplayStatus(totals);
  const overallTier = getHealthTier(overallStatus);
  const overallSummaryText =
    overallTier === 'degraded'
      ? t.systemStatus.attentionRequired
      : overallTier === 'maintenance'
      ? t.systemStatus.maintenanceInProgress
      : t.systemStatus.allSystemsOperational;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1B3A6B]">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#1264D8]/10 dark:bg-[#16B8E8]/15 border border-[#1264D8]/20 dark:border-[#16B8E8]/30 flex items-center justify-center text-[#1264D8] dark:text-[#16B8E8] shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#071B3A] dark:text-white">
              {t.systemStatus.heading}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.systemStatus.subheading}
            </p>
          </div>
        </div>
        <SystemStatus status={overallSummaryText} size="md" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {layers.map((layer) => {
          const Icon = layer.icon;
          const layerStatus = deriveLayerDisplayStatus(layer.counts);
          const total = Math.max(layer.counts.total, 1);
          const opPct = Math.round((layer.counts.operational / total) * 100);
          const maintPct = Math.round((layer.counts.maintenance / total) * 100);
          const critPct = Math.round((layer.counts.critical / total) * 100);

          return (
            <Link
              key={layer.key}
              to={layer.to}
              className="group rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA]/70 dark:bg-[#081F44] p-4 hover:border-[#1264D8] dark:hover:border-[#16B8E8] transition-colors flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[#1264D8] dark:text-[#16B8E8] shrink-0" />
                  <span className="text-xs font-bold text-[#071B3A] dark:text-white truncate">
                    {layer.label}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                  {layer.counts.total}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <SystemStatus status={layerStatus} />
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {layer.counts.operational}/{layer.counts.total}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-sm bg-slate-200 dark:bg-[#132F5C] overflow-hidden flex">
                  {opPct > 0 && (
                    <div className="h-full bg-emerald-500" style={{ width: `${opPct}%` }} />
                  )}
                  {maintPct > 0 && (
                    <div className="h-full bg-amber-400" style={{ width: `${maintPct}%` }} />
                  )}
                  {critPct > 0 && (
                    <div className="h-full bg-red-500" style={{ width: `${critPct}%` }} />
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{layer.counts.operational} {t.systemStatus.operational}</span>
                  {layer.counts.maintenance > 0 && (
                    <span className="text-amber-600 dark:text-amber-400">
                      {layer.counts.maintenance} {t.systemStatus.maintenance}
                    </span>
                  )}
                  {layer.counts.critical > 0 && (
                    <span className="text-red-600 dark:text-red-400">
                      {layer.counts.critical} {t.systemStatus.degraded}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function SystemHealthSummaryStrip({
  systems,
  activeHealthFilter,
  onFilterByHealth,
}: {
  systems: SystemItem[];
  activeHealthFilter: HealthTier | '';
  onFilterByHealth: (tier: HealthTier | '') => void;
}) {
  const { t } = useLanguage();

  const counts = systems.reduce(
    (acc, sys) => {
      const tier = getHealthTier(sys.status);
      acc[tier] += 1;
      return acc;
    },
    { operational: 0, maintenance: 0, degraded: 0, inactive: 0 } as Record<HealthTier, number>
  );

  const items: Array<{ tier: HealthTier; statusSample: string; label: string; count: number }> = [
    { tier: 'operational', statusSample: 'Live', label: t.systemStatus.operational, count: counts.operational },
    { tier: 'maintenance', statusSample: 'Maintenance', label: t.systemStatus.maintenance, count: counts.maintenance },
    { tier: 'inactive', statusSample: 'Archived', label: t.systemStatus.inactive, count: counts.inactive },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {items.map((item) => {
        const isSelected = activeHealthFilter === item.tier;
        return (
          <button
            key={item.tier}
            type="button"
            onClick={() => onFilterByHealth(isSelected ? '' : item.tier)}
            aria-pressed={isSelected}
            className={`text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
              isSelected
                ? 'border-[#1264D8] dark:border-[#16B8E8] bg-[#1264D8]/5 dark:bg-[#16B8E8]/10'
                : 'border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] hover:border-[#1264D8]/60 dark:hover:border-[#16B8E8]/60'
            }`}
          >
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </div>
              <SystemStatus
                status={item.tier === 'operational' ? 'Operational' : item.statusSample}
                variant="inline"
                size="md"
              />
            </div>
            <div className="font-mono text-2xl font-bold text-[#071B3A] dark:text-white tabular-nums">
              {item.count}
            </div>
          </button>
        );
      })}
    </div>
  );
}
