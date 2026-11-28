import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Edit2, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, EmptyState, Modal, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { ClientItem } from '../../types';

const CLIENT_TYPES = ['Enterprise', 'SME', 'Government', 'Startup', 'Individual'] as const;

export function ClientsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState<ClientItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClientItem | null>(null);

  const [form, setForm] = useState({
    clientName: '',
    companyName: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    country: 'Somalia',
    clientType: 'SME' as ClientItem['clientType'],
    registrationDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadClients = async () => {
    setLoading(true);
    try {
      const res = await api.get('/clients');
      setClients(res.data?.data || []);
    } catch {
      showToast('Failed to load clients.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      clientName: '', companyName: '', phone: '', whatsapp: '', email: '',
      address: '', country: 'Somalia', clientType: 'SME',
      registrationDate: new Date().toISOString().slice(0, 10), notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: ClientItem) => {
    setEditing(c);
    setForm({
      clientName: c.clientName,
      companyName: c.companyName || '',
      phone: c.phone || '',
      whatsapp: c.whatsapp || '',
      email: c.email || '',
      address: c.address || '',
      country: c.country || 'Somalia',
      clientType: c.clientType,
      registrationDate: (c.registrationDate || '').slice(0, 10),
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/clients/${editing._id}`, form);
        showToast('Client updated.', 'success');
      } else {
        await api.post('/clients', form);
        showToast('Client added to CRM.', 'success');
      }
      setModalOpen(false);
      setSearchParams({});
      loadClients();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to save client.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await api.delete(`/clients/${deleteTarget._id}`);
    showToast('Client removed.', 'info');
    setDeleteTarget(null);
    loadClients();
  };

  const filtered = clients.filter((c) => {
    const matchType = !typeFilter || c.clientType === typeFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || [c.clientName, c.companyName, c.email, c.phone].some((v) => String(v || '').toLowerCase().includes(q));
    return matchType && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Client Management (CRM)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Track client organizations, linked systems, and project billing balances.</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Client
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clients..." className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm" />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm">
          <option value="">All Client Types</option>
          {CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No clients added yet" description="Create client profiles to link multiple systems, contracts, and payments." actionLabel="Add Client" onAction={openCreate} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4 font-semibold">Client / Organization</th>
                <th className="py-3 px-4 font-semibold">Contact</th>
                <th className="py-3 px-4 font-semibold text-right">Projects</th>
                <th className="py-3 px-4 font-semibold text-right">Paid</th>
                <th className="py-3 px-4 font-semibold text-right">Balance</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {filtered.map((c) => (
                <tr key={c._id} className="hover:bg-[#F3F6FA]/60 dark:hover:bg-[#0E2954]/50">
                  <td className="py-3 px-4">
                    <Link to={`/admin/clients/${c._id}`} className="font-semibold hover:text-[#1264D8]">{c.clientName}</Link>
                    <div className="text-xs text-slate-500">{c.companyName || c.clientType} · {c.country}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-600 dark:text-slate-300">
                    <div>{c.email || '—'}</div>
                    <div>{c.phone || c.whatsapp || '—'}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.stats?.totalProjects ?? 0}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">${(c.stats?.amountPaid ?? 0).toLocaleString()}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#FF9417]">${(c.stats?.remainingBalance ?? 0).toLocaleString()}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link to={`/admin/clients/${c._id}`} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]"><Eye className="w-3.5 h-3.5" /></Link>
                      <button onClick={() => openEdit(c)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setDeleteTarget(c)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Client' : 'Add New Client'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Client Name *</label>
              <input required value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Company Name</label>
              <input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">WhatsApp</label>
              <input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Client Type</label>
              <select value={form.clientType} onChange={(e) => setForm({ ...form, clientType: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">
                {CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Country</label>
              <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Address & Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Client</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete Client" message={`Remove client "${deleteTarget?.clientName}"?`} destructive onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
