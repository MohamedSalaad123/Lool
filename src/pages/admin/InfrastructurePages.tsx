import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { EmptyState, Modal, StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { DatabaseItem, DomainItem, HostingItem, SystemItem } from '../../types';

// ======================== DOMAINS PAGE ========================
export function DomainsPage() {
  const { showToast } = useToast();
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    domainName: '', systemId: '', registrar: 'Namecheap', registrarUrl: '',
    expirationDate: '', renewalCost: 15, dnsProvider: 'Cloudflare',
    sslStatus: 'Active' as DomainItem['sslStatus'], autoRenewal: true, notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, sRes] = await Promise.all([api.get('/domains'), api.get('/systems').catch(() => ({ data: { data: [] } }))]);
      setDomains(dRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = systems.find((s) => s._id === form.systemId);
    try {
      await api.post('/domains', { ...form, systemName: sys?.name || '', renewalCost: Number(form.renewalCost) });
      showToast('Domain added.', 'success');
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to add domain.', 'error');
    }
  };

  const filtered = domains.filter((d) => !search || d.domainName.toLowerCase().includes(search.toLowerCase()) || d.registrar.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Domain & SSL Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">Track registrars, DNS providers, expiration alerts, and SSL certificates.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Domain
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search domains..." className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm" />
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No domains registered" description="Add domain names to receive automatic expiration and SSL alerts." actionLabel="Add Domain" onAction={() => setModalOpen(true)} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4">Domain</th>
                <th className="py-3 px-4">Registrar / DNS</th>
                <th className="py-3 px-4">Expiration</th>
                <th className="py-3 px-4">SSL Status</th>
                <th className="py-3 px-4 text-right">Renewal</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {filtered.map((d) => (
                <tr key={d._id}>
                  <td className="py-3 px-4 font-mono font-semibold">
                    {d.domainName}
                    {d.systemName && <div className="font-sans text-xs font-normal text-slate-500">{d.systemName}</div>}
                  </td>
                  <td className="py-3 px-4 text-xs">{d.registrar} · {d.dnsProvider}</td>
                  <td className="py-3 px-4 font-mono text-xs">{d.expirationDate}</td>
                  <td className="py-3 px-4"><StatusText status={d.sslStatus} /></td>
                  <td className="py-3 px-4 text-right font-mono text-xs">${d.renewalCost}/yr</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    {d.registrarUrl && <a href={d.registrarUrl} target="_blank" rel="noreferrer" className="inline-block p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]"><ExternalLink className="w-3.5 h-3.5" /></a>}
                    <button onClick={async () => { await api.delete(`/domains/${d._id}`); load(); }} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Domain Record">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Domain Name *</label><input required placeholder="example.so" value={form.domainName} onChange={(e) => setForm({ ...form, domainName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
            <div><label className="block text-xs font-semibold mb-1">Related System</label><select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Registrar *</label><input required value={form.registrar} onChange={(e) => setForm({ ...form, registrar: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Expiration Date *</label><input required type="date" value={form.expirationDate} onChange={(e) => setForm({ ...form, expirationDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
            <div><label className="block text-xs font-semibold mb-1">SSL Status</label><select value={form.sslStatus} onChange={(e) => setForm({ ...form, sslStatus: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{['Active', 'Expiring Soon', 'Expired', 'Pending'].map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Domain</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== HOSTING PAGE ========================
export function HostingPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<HostingItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    provider: 'Render' as HostingItem['provider'],
    serviceName: '', systemId: '', dashboardUrl: '', deploymentUrl: '',
    serviceType: 'Web Service', region: 'eu-west', monthlyCost: 0, billingDate: '',
    status: 'Active' as HostingItem['status'],
  });

  const load = async () => {
    setLoading(true);
    try {
      const [hRes, sRes] = await Promise.all([api.get('/hosting'), api.get('/systems').catch(() => ({ data: { data: [] } }))]);
      setItems(hRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = systems.find((s) => s._id === form.systemId);
    try {
      await api.post('/hosting', { ...form, systemName: sys?.name || '', monthlyCost: Number(form.monthlyCost) });
      showToast('Hosting service saved.', 'success');
      setModalOpen(false);
      load();
    } catch (err: any) { showToast(err.response?.data?.error || 'Failed to save.', 'error'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Hosting Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">Render, Vercel, Netlify, Railway, DigitalOcean, AWS, and custom servers.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Hosting
        </button>
      </div>

      {loading ? <TableSkeleton /> : items.length === 0 ? (
        <EmptyState title="No hosting services tracked" description="Track cloud deployments, server regions, billing dates, and dashboards." actionLabel="Add Hosting" onAction={() => setModalOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((h) => (
            <div key={h._id} className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8]">{h.provider} · {h.serviceType}</div>
                  <h3 className="font-bold text-base">{h.serviceName}</h3>
                </div>
                <StatusText status={h.status} />
              </div>
              <div className="text-xs text-slate-500 font-mono">{h.systemName || 'Unassigned'} · ${h.monthlyCost}/mo</div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#132F5C] text-xs">
                {h.dashboardUrl ? <a href={h.dashboardUrl} target="_blank" rel="noreferrer" className="text-[#1264D8] hover:underline">Console</a> : <span />}
                <button onClick={async () => { await api.delete(`/hosting/${h._id}`); load(); }} className="text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Hosting Service">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Provider</label><select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{['Render', 'Vercel', 'Netlify', 'Railway', 'DigitalOcean', 'AWS', 'Other'].map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">Service Name *</label><input required value={form.serviceName} onChange={(e) => setForm({ ...form, serviceName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Related System</label><select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">Monthly Cost (USD)</label><input type="number" min={0} value={form.monthlyCost} onChange={(e) => setForm({ ...form, monthlyCost: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
          </div>
          <div><label className="block text-xs font-semibold mb-1">Dashboard URL</label><input value={form.dashboardUrl} onChange={(e) => setForm({ ...form, dashboardUrl: e.target.value })} placeholder="https://dashboard.render.com/..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Service</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== DATABASES PAGE ========================
export function DatabasesPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<DatabaseItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    databaseName: '', databaseType: 'MongoDB' as DatabaseItem['databaseType'],
    provider: 'MongoDB Atlas', systemId: '', host: '', username: '',
    password: '', connectionString: '', backupFrequency: 'Daily',
    backupLocation: 'AWS S3 / Isolated Storage', status: 'Healthy' as DatabaseItem['status'],
  });

  const load = async () => {
    setLoading(true);
    try {
      const [dbRes, sRes] = await Promise.all([api.get('/databases'), api.get('/systems').catch(() => ({ data: { data: [] } }))]);
      setItems(dbRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = systems.find((s) => s._id === form.systemId);
    try {
      await api.post('/databases', { ...form, systemName: sys?.name || '' });
      showToast('Database inventory record encrypted & saved.', 'success');
      setModalOpen(false);
      load();
    } catch (err: any) { showToast(err.response?.data?.error || 'Failed to save.', 'error'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Database Inventory</h1>
          <p className="text-xs text-slate-500 mt-0.5">Organize MongoDB, PostgreSQL, MySQL, and SQLite records securely with encrypted connection metadata.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Database
        </button>
      </div>

      {loading ? <TableSkeleton /> : items.length === 0 ? (
        <EmptyState title="No databases inventoried" description="Store encrypted database host details, backup schedules, and ownership safely." actionLabel="Add Database" onAction={() => setModalOpen(true)} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4">Database</th>
                <th className="py-3 px-4">Type / Provider</th>
                <th className="py-3 px-4">Backup Frequency</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {items.map((d) => (
                <tr key={d._id}>
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold">{d.databaseName}</div>
                    <div className="text-xs text-slate-500">{d.systemName || 'Unassigned'}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">{d.databaseType} · {d.provider}</td>
                  <td className="py-3 px-4 text-xs">{d.backupFrequency}</td>
                  <td className="py-3 px-4"><StatusText status={d.status} /></td>
                  <td className="py-3 px-4 text-right">
                    <button onClick={async () => { await api.delete(`/databases/${d._id}`); load(); }} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Database Record">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Database Name *</label><input required value={form.databaseName} onChange={(e) => setForm({ ...form, databaseName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
            <div><label className="block text-xs font-semibold mb-1">Database Type</label><select value={form.databaseType} onChange={(e) => setForm({ ...form, databaseType: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{['MongoDB', 'PostgreSQL', 'MySQL', 'SQLite', 'Other'].map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Provider</label><input value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Related System</label><select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
          </div>
          <div><label className="block text-xs font-semibold mb-1">Connection String (AES-256-GCM Encrypted)</label><input type="password" value={form.connectionString} onChange={(e) => setForm({ ...form, connectionString: e.target.value })} placeholder="mongodb+srv://..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Encrypt & Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
