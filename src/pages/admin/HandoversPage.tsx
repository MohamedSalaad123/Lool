import React, { useEffect, useState } from 'react';
import { CheckSquare, Plus, Printer, Trash2 } from 'lucide-react';
import { EmptyState, Modal, StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { HandoverItem, SystemItem } from '../../types';

const CHECKLIST_LABELS: Array<{ key: keyof HandoverItem['checklist']; label: string }> = [
  { key: 'websiteTested', label: 'Website tested' },
  { key: 'adminLoginTested', label: 'Admin login tested' },
  { key: 'domainOwnershipConfirmed', label: 'Domain ownership confirmed' },
  { key: 'hostingAccessTransferred', label: 'Hosting access transferred' },
  { key: 'databaseAccessTransferred', label: 'Database access transferred' },
  { key: 'sourceCodeDelivered', label: 'Source code delivered' },
  { key: 'documentationDelivered', label: 'Documentation delivered' },
  { key: 'backupCompleted', label: 'Backup completed' },
  { key: 'clientConfirmationReceived', label: 'Client confirmation received' },
];

export function HandoversPage() {
  const { showToast } = useToast();
  const [handovers, setHandovers] = useState<HandoverItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [printingItem, setPrintingItem] = useState<HandoverItem | null>(null);

  const [form, setForm] = useState({
    systemId: '',
    clientName: '',
    handoverDate: new Date().toISOString().slice(0, 10),
    websiteUrl: '',
    domainInfo: '',
    hostingInfo: '',
    databaseOwnership: 'Client MongoDB Atlas Organization',
    githubRepo: '',
    documentationRef: '',
    notes: '',
    status: 'In Progress' as HandoverItem['status'],
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [hRes, sRes] = await Promise.all([
        api.get('/handovers'),
        api.get('/systems'),
      ]);
      setHandovers(hRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } catch {
      showToast('Failed to load handovers.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = systems.find((s) => s._id === form.systemId);
    if (!sys) return;
    try {
      await api.post('/handovers', {
        ...form,
        systemName: sys.name,
        clientId: sys.clientId || '',
        clientName: form.clientName || sys.clientName || 'Client Organization',
      });
      showToast('Handover workflow initialized.', 'success');
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to create handover.', 'error');
    }
  };

  const toggleCheck = async (item: HandoverItem, key: keyof HandoverItem['checklist']) => {
    const updatedChecklist = { ...item.checklist, [key]: !item.checklist[key] };
    await api.put(`/handovers/${item._id}`, { checklist: updatedChecklist });
    loadData();
  };

  const updateStatus = async (item: HandoverItem, status: HandoverItem['status']) => {
    await api.put(`/handovers/${item._id}`, { status });
    showToast(`Handover status updated to ${status}.`, 'success');
    loadData();
  };

  const handlePrint = (item: HandoverItem) => {
    setPrintingItem(item);
    setTimeout(() => window.print(), 120);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">System Delivery & Handover</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track ownership transfer checklists. Plaintext passwords are never included in printable handover reports.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Start Handover
        </button>
      </div>

      {/* Printable Report View (visible on print) */}
      {printingItem && (
        <div className="hidden print:block p-8 bg-white text-[#071B3A] border border-slate-300 rounded-xl space-y-4">
          <h2 className="text-2xl font-bold">LOOL TECHNOLOGY CENTER — Official System Handover Certificate</h2>
          <p className="text-sm">Dhammaan Nidaamyadaada, Hal Meel. · All Your Systems. One Secure Place.</p>
          <hr />
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><strong>System:</strong> {printingItem.systemName}</div>
            <div><strong>Client:</strong> {printingItem.clientName}</div>
            <div><strong>Handover Date:</strong> {printingItem.handoverDate}</div>
            <div><strong>Status:</strong> {printingItem.status}</div>
            <div><strong>Website URL:</strong> {printingItem.websiteUrl || '—'}</div>
            <div><strong>Responsible Engineer:</strong> {printingItem.responsibleEmployee || '—'}</div>
          </div>
          <h3 className="font-bold pt-4">Verification Checklist</h3>
          <ul className="space-y-1 text-sm">
            {CHECKLIST_LABELS.map((c) => (
              <li key={c.key}>[{printingItem.checklist?.[c.key] ? 'X' : ' '}] {c.label}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-500 pt-6">
            Security Notice: Credentials are transferred exclusively through authorized encrypted channels and never printed in PDF reports.
          </p>
        </div>
      )}

      {loading ? <TableSkeleton /> : handovers.length === 0 ? (
        <EmptyState title="No handovers started yet" description="Initialize a handover checklist when a system approaches client delivery." actionLabel="Start Handover" onAction={() => setModalOpen(true)} />
      ) : (
        <div className="no-print space-y-5">
          {handovers.map((h) => {
            const doneCount = CHECKLIST_LABELS.filter((c) => h.checklist?.[c.key]).length;
            return (
              <div key={h._id} className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="font-display text-lg font-bold">{h.systemName}</h2>
                      <StatusText status={h.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Client: <strong>{h.clientName}</strong> · Date: <span className="font-mono">{h.handoverDate || 'Pending'}</span> · Checklist: <span className="font-mono">{doneCount}/9</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={h.status}
                      onChange={(e) => updateStatus(h, e.target.value as HandoverItem['status'])}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#071B3A] text-xs font-semibold"
                    >
                      {['Not Started', 'In Progress', 'Ready for Handover', 'Handed Over', 'Confirmed by Client'].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => handlePrint(h)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-xs font-semibold hover:border-[#1264D8]"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print Report
                    </button>
                    <button
                      onClick={async () => { await api.delete(`/handovers/${h._id}`); loadData(); }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  {CHECKLIST_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200/80 dark:border-[#1B3A6B] bg-[#F3F6FA]/70 dark:bg-[#071B3A] text-xs font-medium cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(h.checklist?.[item.key])}
                        onChange={() => toggleCheck(h, item.key)}
                        className="rounded"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Initialize System Handover">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">System *</label>
              <select
                required
                value={form.systemId}
                onChange={(e) => {
                  const sys = systems.find((s) => s._id === e.target.value);
                  setForm({
                    ...form,
                    systemId: e.target.value,
                    clientName: sys?.clientName || form.clientName,
                    websiteUrl: sys?.website?.websiteUrl || form.websiteUrl,
                    domainInfo: sys?.website?.domainName || form.domainInfo,
                    githubRepo: sys?.development?.githubRepoUrl || form.githubRepo,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
              >
                <option value="">-- Select System --</option>
                {systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Client Name *</label>
              <input required value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Handover Date</label>
              <input type="date" value={form.handoverDate} onChange={(e) => setForm({ ...form, handoverDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Database Ownership</label>
              <input value={form.databaseOwnership} onChange={(e) => setForm({ ...form, databaseOwnership: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Handover Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5" /> Create Handover
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
