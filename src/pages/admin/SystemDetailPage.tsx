import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, KeyRound } from 'lucide-react';
import { StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { api } from '../../services/api';

const TABS = [
  'Overview', 'Website', 'Domain', 'Hosting', 'Database',
  'Credentials', 'Documentation', 'Tasks', 'Client', 'Handover History', 'Activity Logs',
] as const;

type TabName = typeof TABS[number];

export function SystemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<TabName>('Overview');
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .get(`/systems/${id}`)
      .then((res) => setPayload(res.data?.data))
      .catch(() => setPayload(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <TableSkeleton rows={6} />;
  if (!payload?.system) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-slate-500 mb-4">System record not found.</p>
        <Link to="/admin/systems" className="text-sm font-semibold text-[#1264D8]">Back to Systems</Link>
      </div>
    );
  }

  const sys = payload.system;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link to="/admin/systems" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#1264D8] mb-2">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Systems</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">{sys.name}</h1>
            <StatusText status={sys.status} />
          </div>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-1">
            {sys.projectCode} · {sys.category} · {sys.isPublic ? 'Public Portfolio' : 'Private Internal'}
          </p>
        </div>

        {sys.website?.websiteUrl && (
          <a
            href={sys.website.websiteUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <span>Open Live Site</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* 11 Required System Detail Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200 dark:border-[#1B3A6B]">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg whitespace-nowrap shrink-0 transition-colors ${
              activeTab === tab
                ? 'bg-[#1264D8] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0B2247]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
        {activeTab === 'Overview' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-sm font-bold mb-2">System Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{sys.description || 'No description provided.'}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-[#132F5C]">
              <div><div className="text-xs text-slate-500">Start Date</div><div className="font-mono text-sm font-semibold mt-0.5">{sys.startDate || '—'}</div></div>
              <div><div className="text-xs text-slate-500">Expected Delivery</div><div className="font-mono text-sm font-semibold mt-0.5">{sys.expectedCompletionDate || '—'}</div></div>
              <div><div className="text-xs text-slate-500">Frontend</div><div className="text-sm font-semibold mt-0.5">{sys.development?.frontendFramework || '—'}</div></div>
              <div><div className="text-xs text-slate-500">Backend / DB</div><div className="text-sm font-semibold mt-0.5">{sys.development?.backendFramework || '—'} · {sys.development?.databaseTechnology || '—'}</div></div>
            </div>
            {sys.development?.developerNotes && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#132F5C]">
                <div className="text-xs text-slate-500 mb-1">Developer Notes</div>
                <p className="text-sm whitespace-pre-wrap">{sys.development.developerNotes}</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'Website' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div><span className="text-xs text-slate-500 block">Website URL</span><span className="font-mono">{sys.website?.websiteUrl || '—'}</span></div>
            <div><span className="text-xs text-slate-500 block">Domain Name</span><span className="font-mono">{sys.website?.domainName || '—'}</span></div>
            <div><span className="text-xs text-slate-500 block">Frontend URL</span><span className="font-mono">{sys.website?.frontendUrl || '—'}</span></div>
            <div><span className="text-xs text-slate-500 block">Backend API URL</span><span className="font-mono">{sys.website?.apiBaseUrl || sys.website?.backendUrl || '—'}</span></div>
            <div><span className="text-xs text-slate-500 block">GitHub Repository</span><span className="font-mono">{sys.development?.githubRepoUrl || '—'}</span></div>
            <div><span className="text-xs text-slate-500 block">Release Version</span><span className="font-mono">{sys.development?.version || '1.0.0'}</span></div>
          </div>
        )}

        {activeTab === 'Domain' && (
          <div className="space-y-3">
            {payload.domains.length === 0 ? (
              <p className="text-sm text-slate-500">No linked domain records. Add one in the Domains module.</p>
            ) : payload.domains.map((d: any) => (
              <div key={d._id} className="p-4 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center">
                <div>
                  <div className="font-mono font-bold text-sm">{d.domainName}</div>
                  <div className="text-xs text-slate-500">{d.registrar} · Expires {d.expirationDate}</div>
                </div>
                <StatusText status={d.sslStatus} />
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Hosting' && (
          <div className="space-y-3">
            {payload.hosting.length === 0 ? (
              <p className="text-sm text-slate-500">No linked hosting services. Add one in the Hosting module.</p>
            ) : payload.hosting.map((h: any) => (
              <div key={h._id} className="p-4 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center">
                <div>
                  <div className="font-bold text-sm">{h.provider} — {h.serviceName}</div>
                  <div className="text-xs text-slate-500 font-mono">{h.deploymentUrl || h.region} · ${h.monthlyCost}/mo</div>
                </div>
                <StatusText status={h.status} />
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Database' && (
          <div className="space-y-3">
            {payload.databases.length === 0 ? (
              <p className="text-sm text-slate-500">No linked database records. Register one in the Databases module.</p>
            ) : payload.databases.map((dbItem: any) => (
              <div key={dbItem._id} className="p-4 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center">
                <div>
                  <div className="font-bold text-sm">{dbItem.databaseName} ({dbItem.databaseType})</div>
                  <div className="text-xs text-slate-500">{dbItem.provider} · Backup: {dbItem.backupFrequency}</div>
                </div>
                <StatusText status={dbItem.status} />
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Credentials' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">Secrets remain AES-256-GCM encrypted and can only be revealed inside the Password Vault.</p>
              <Link to="/admin/vault" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Open Vault</span>
              </Link>
            </div>
            {payload.credentials.length === 0 ? (
              <p className="text-sm text-slate-500">No credentials linked to this system.</p>
            ) : payload.credentials.map((c: any) => (
              <div key={c._id} className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center text-xs">
                <div>
                  <div className="font-bold text-sm">{c.title}</div>
                  <div className="text-slate-500">{c.category} · {c.username || c.serviceProvider}</div>
                </div>
                <span className="font-mono text-slate-500">{c.handoverStatus}</span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Documentation' && (
          <div className="space-y-3">
            {payload.documents.length === 0 ? (
              <p className="text-sm text-slate-500">No documents attached to this system yet.</p>
            ) : payload.documents.map((doc: any) => (
              <div key={doc._id} className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center text-xs">
                <div>
                  <div className="font-bold text-sm">{doc.title}</div>
                  <div className="text-slate-500">{doc.category} · {doc.fileName}</div>
                </div>
                <a href={`/api/documents/${doc._id}/download`} className="font-semibold text-[#1264D8] hover:underline">Download</a>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Tasks' && (
          <div className="space-y-3">
            {payload.tasks.length === 0 ? (
              <p className="text-sm text-slate-500">No tasks assigned to this system yet.</p>
            ) : payload.tasks.map((task: any) => (
              <div key={task._id} className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] flex justify-between items-center text-xs">
                <div>
                  <div className="font-bold text-sm">{task.title}</div>
                  <div className="text-slate-500">{task.assignedToName || 'Unassigned'} · Deadline {task.deadline || '—'}</div>
                </div>
                <StatusText status={task.status} />
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Client' && (
          payload.client ? (
            <div className="space-y-2 text-sm">
              <div className="font-bold text-base">{payload.client.clientName}</div>
              <div className="text-slate-500">{payload.client.companyName} · {payload.client.clientType}</div>
              <div className="font-mono text-xs pt-2">{payload.client.email} · {payload.client.phone}</div>
              <Link to={`/admin/clients/${payload.client._id}`} className="inline-block pt-2 text-xs font-semibold text-[#1264D8]">
                View Full Client CRM Profile →
              </Link>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No client linked ({sys.clientName || 'Internal / Showcase'}).</p>
          )
        )}

        {activeTab === 'Handover History' && (
          <div className="space-y-3">
            {payload.handovers.length === 0 ? (
              <p className="text-sm text-slate-500">No handover record started for this system yet.</p>
            ) : payload.handovers.map((h: any) => (
              <div key={h._id} className="p-4 rounded-lg border border-slate-200 dark:border-[#1B3A6B] space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-sm">Handover to {h.clientName}</span>
                  <StatusText status={h.status} />
                </div>
                <div className="text-xs text-slate-500">Responsible: {h.responsibleEmployee} · Date: {h.handoverDate || 'Pending'}</div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Activity Logs' && (
          <div className="divide-y divide-slate-100 dark:divide-[#132F5C]">
            {payload.activities.length === 0 ? (
              <p className="text-sm text-slate-500">No recorded activity events yet.</p>
            ) : payload.activities.map((a: any) => (
              <div key={a._id} className="py-2.5 flex justify-between text-xs">
                <span><strong>{a.actorName}</strong> {a.action}</span>
                <span className="font-mono text-slate-400">{String(a.createdAt || '').slice(0, 19).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
