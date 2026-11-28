import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Eye, Globe, Lock, Plus, Search, Trash2, Edit2 } from 'lucide-react';
import { ConfirmDialog, EmptyState, Modal, TableSkeleton } from '../../components/UiPrimitives';
import {
  getHealthTier,
  SystemHealthSummaryStrip,
  SystemStatus as SystemStatusBadge,
  type HealthTier,
} from '../../components/SystemStatus';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { ClientItem, SystemItem, SystemStatus } from '../../types';

const STATUS_OPTIONS: SystemStatus[] = [
  'Planning', 'Development', 'Testing', 'Ready for Delivery',
  'Live', 'Handed Over', 'Maintenance', 'Archived',
];

const CATEGORIES = [
  'Website Development',
  'Web Application Development',
  'Management Systems',
  'Warehouse Management Systems',
  'Construction Store Management Systems',
  'Custom Software Development',
  'Business Automation',
];

const emptySystemForm = {
  name: '',
  projectCode: '',
  category: 'Management Systems',
  description: '',
  summarySo: '',
  clientId: '',
  clientName: '',
  clientPhone: '',
  clientEmail: '',
  startDate: new Date().toISOString().slice(0, 10),
  expectedCompletionDate: '',
  actualCompletionDate: '',
  status: 'Planning' as SystemStatus,
  isPublic: false,
  projectValue: 0,
  currency: 'USD' as 'USD' | 'SOS',
  websiteUrl: '',
  domainName: '',
  frontendUrl: '',
  backendUrl: '',
  apiBaseUrl: '',
  programmingLanguage: 'TypeScript',
  frontendFramework: 'React + Tailwind CSS',
  backendFramework: 'Node.js + Express',
  databaseTechnology: 'MongoDB Atlas',
  githubRepoUrl: '',
  version: '1.0.0',
  technologies: 'React, TypeScript, Node.js, MongoDB',
  developerNotes: '',
};

export function SystemsPage() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [healthFilter, setHealthFilter] = useState<HealthTier | ''>('');

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptySystemForm);
  const [deleteTarget, setDeleteTarget] = useState<SystemItem | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sysRes, cliRes] = await Promise.all([
        api.get('/systems'),
        api.get('/clients').catch(() => ({ data: { data: [] } })),
      ]);
      setSystems(sysRes.data?.data || []);
      setClients(cliRes.data?.data || []);
    } catch {
      showToast('Failed to load systems.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptySystemForm);
    setModalOpen(true);
  };

  const openEdit = (sys: SystemItem) => {
    setEditingId(sys._id);
    setForm({
      name: sys.name,
      projectCode: sys.projectCode,
      category: sys.category,
      description: sys.description || '',
      summarySo: sys.summarySo || '',
      clientId: sys.clientId || '',
      clientName: sys.clientName || '',
      clientPhone: sys.clientPhone || '',
      clientEmail: sys.clientEmail || '',
      startDate: sys.startDate || '',
      expectedCompletionDate: sys.expectedCompletionDate || '',
      actualCompletionDate: sys.actualCompletionDate || '',
      status: sys.status,
      isPublic: Boolean(sys.isPublic),
      projectValue: sys.projectValue || 0,
      currency: sys.currency || 'USD',
      websiteUrl: sys.website?.websiteUrl || '',
      domainName: sys.website?.domainName || '',
      frontendUrl: sys.website?.frontendUrl || '',
      backendUrl: sys.website?.backendUrl || '',
      apiBaseUrl: sys.website?.apiBaseUrl || '',
      programmingLanguage: sys.development?.programmingLanguage || 'TypeScript',
      frontendFramework: sys.development?.frontendFramework || 'React',
      backendFramework: sys.development?.backendFramework || 'Node.js / Express',
      databaseTechnology: sys.development?.databaseTechnology || 'MongoDB',
      githubRepoUrl: sys.development?.githubRepoUrl || '',
      version: sys.development?.version || '1.0.0',
      technologies: (sys.development?.technologies || []).join(', '),
      developerNotes: sys.development?.developerNotes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      projectCode: form.projectCode || undefined,
      category: form.category,
      description: form.description,
      summarySo: form.summarySo,
      clientId: form.clientId,
      clientName: form.clientName,
      clientPhone: form.clientPhone,
      clientEmail: form.clientEmail,
      startDate: form.startDate,
      expectedCompletionDate: form.expectedCompletionDate,
      actualCompletionDate: form.actualCompletionDate,
      status: form.status,
      isPublic: form.isPublic,
      projectValue: Number(form.projectValue) || 0,
      currency: form.currency,
      website: {
        websiteUrl: form.websiteUrl,
        domainName: form.domainName,
        frontendUrl: form.frontendUrl,
        backendUrl: form.backendUrl,
        apiBaseUrl: form.apiBaseUrl,
      },
      development: {
        programmingLanguage: form.programmingLanguage,
        frontendFramework: form.frontendFramework,
        backendFramework: form.backendFramework,
        databaseTechnology: form.databaseTechnology,
        githubRepoUrl: form.githubRepoUrl,
        version: form.version,
        developerNotes: form.developerNotes,
        technologies: form.technologies.split(',').map((s) => s.trim()).filter(Boolean),
      },
    };

    try {
      if (editingId) {
        await api.put(`/systems/${editingId}`, payload);
        showToast('System updated successfully.', 'success');
      } else {
        await api.post('/systems', payload);
        showToast('System created successfully.', 'success');
      }
      setModalOpen(false);
      setSearchParams({});
      loadData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to save system.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/systems/${deleteTarget._id}`);
      showToast('System deleted.', 'info');
      setDeleteTarget(null);
      loadData();
    } catch {
      showToast('Delete failed.', 'error');
    }
  };

  const filtered = systems.filter((s) => {
    const matchStatus = !statusFilter || s.status === statusFilter;
    const matchHealth = !healthFilter || getHealthTier(s.status) === healthFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      [s.name, s.projectCode, s.clientName, s.category, s.website?.domainName]
        .some((v) => String(v || '').toLowerCase().includes(q));
    return matchStatus && matchHealth && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">
            {t.sidebar.systems}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage developed systems, websites, visibility, and technical specifications.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.common.add}</span>
        </button>
      </div>

      {!loading && systems.length > 0 && (
        <SystemHealthSummaryStrip
          systems={systems}
          activeHealthFilter={healthFilter}
          onFilterByHealth={setHealthFilter}
        />
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search systems by name, code, client, or domain..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm focus:outline-none focus:border-[#1264D8]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm focus:outline-none focus:border-[#1264D8]"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t.common.noData}
          description="Register your first system to track domains, hosting, databases, tasks, and handovers."
          actionLabel={t.common.add}
          onAction={openCreate}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 dark:text-slate-400 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4 font-semibold">System</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Client</th>
                <th className="py-3 px-4 font-semibold">Visibility</th>
                <th className="py-3 px-4 font-semibold">{t.common.status}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {filtered.map((sys) => (
                <tr key={sys._id} className="hover:bg-[#F3F6FA]/60 dark:hover:bg-[#0E2954]/50">
                  <td className="py-3 px-4">
                    <Link to={`/admin/systems/${sys._id}`} className="font-semibold text-[#071B3A] dark:text-white hover:text-[#1264D8] dark:hover:text-[#16B8E8]">
                      {sys.name}
                    </Link>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {sys.projectCode}{sys.website?.domainName ? ` · ${sys.website.domainName}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{sys.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{sys.clientName || 'Internal / Showcase'}</td>
                  <td className="py-3 px-4 text-xs">
                    {sys.isPublic ? (
                      <span className="inline-flex items-center gap-1 text-[#1264D8] dark:text-[#16B8E8] font-semibold">
                        <Globe className="w-3.5 h-3.5" /> Public
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Lock className="w-3.5 h-3.5" /> Private
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4"><SystemStatusBadge status={sys.status} showHealthState /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/admin/systems/${sys._id}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] hover:border-[#1264D8]"
                        title="View Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        onClick={() => openEdit(sys)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] hover:border-[#1264D8]"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={`/api/systems/${sys._id}/export`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] hover:border-[#1264D8]"
                        title="Export Safe JSON"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => setDeleteTarget(sys)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-red-600 hover:border-red-500"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit System' : 'Add New System'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">System Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as SystemStatus })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              >
                {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Client</label>
              <select
                value={form.clientId}
                onChange={(e) => {
                  const cl = clients.find((c) => c._id === e.target.value);
                  setForm({
                    ...form,
                    clientId: e.target.value,
                    clientName: cl?.clientName || form.clientName,
                    clientEmail: cl?.email || form.clientEmail,
                    clientPhone: cl?.phone || form.clientPhone,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              >
                <option value="">-- Select Client (Optional) --</option>
                {clients.map((c) => <option key={c._id} value={c._id}>{c.clientName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Project Value ({form.currency})</label>
              <input
                type="number"
                min={0}
                value={form.projectValue}
                onChange={(e) => setForm({ ...form, projectValue: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Website URL</label>
              <input
                placeholder="https://..."
                value={form.websiteUrl}
                onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Domain Name</label>
              <input
                placeholder="app.client.so"
                value={form.domainName}
                onChange={(e) => setForm({ ...form, domainName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Expected Completion</label>
              <input
                type="date"
                value={form.expectedCompletionDate}
                onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">GitHub Repo URL</label>
              <input
                placeholder="https://github.com/..."
                value={form.githubRepoUrl}
                onChange={(e) => setForm({ ...form, githubRepoUrl: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Technologies (comma-separated)</label>
            <input
              value={form.technologies}
              onChange={(e) => setForm({ ...form, technologies: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Description (English)</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.isPublic}
              onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
              className="rounded"
            />
            <span>Publish to Public Website Portfolio (hides all private client & database info)</span>
          </label>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] text-xs font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-xs font-semibold"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete System"
        message={`Remove "${deleteTarget?.name}" from system registry?`}
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
