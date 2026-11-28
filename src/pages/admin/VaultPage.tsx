import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy, Eye, EyeOff, KeyRound, Lock, Plus, RefreshCw, ShieldAlert,
  ShieldCheck, Trash2, Unlock, Edit2,
} from 'lucide-react';
import { ConfirmDialog, EmptyState, Modal, StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getInMemoryVaultToken, setInMemoryVaultToken } from '../../services/api';
import type { CredentialItem, SystemItem } from '../../types';

const VAULT_CATEGORIES = [
  'Website Admin', 'Client Admin', 'Hosting Login', 'Domain Registrar',
  'Database Login', 'GitHub', 'Email Accounts', 'API Keys',
  'Environment Variables', 'Server Credentials', 'Other Credentials',
];

function evaluateStrength(pwd: string): { label: string; score: number } {
  if (!pwd) return { label: 'None', score: 0 };
  let score = 0;
  if (pwd.length >= 10) score += 1;
  if (pwd.length >= 16) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score += 1;
  const labels = ['Weak', 'Fair', 'Good', 'Strong', 'Maximum'];
  return { label: labels[score], score };
}

export function VaultPage() {
  const { user, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [credentials, setCredentials] = useState<CredentialItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [keyStatus, setKeyStatus] = useState<{ isPersistentKeyConfigured: boolean; keySource: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [systemFilter, setSystemFilter] = useState('');

  const [isUnlocked, setIsUnlocked] = useState(Boolean(getInMemoryVaultToken()));
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [masterPwdInput, setMasterPwdInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [revealedMap, setRevealedMap] = useState<Record<string, { password?: string; apiKey?: string; secretKey?: string }>>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CredentialItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CredentialItem | null>(null);
  const [masterSetupOpen, setMasterSetupOpen] = useState(false);
  const [masterSetupForm, setMasterSetupForm] = useState({ accountPassword: '', masterPassword: '' });

  const [form, setForm] = useState({
    title: '',
    systemId: '',
    category: 'Website Admin',
    serviceProvider: '',
    loginUrl: '',
    username: '',
    email: '',
    password: '',
    apiKey: '',
    secretKey: '',
    expirationDate: '',
    handoverStatus: 'Under LOOL Control' as 'Under LOOL Control' | 'Scheduled' | 'Transferred',
    notes: '',
  });

  const lockVault = () => {
    setInMemoryVaultToken(null);
    setIsUnlocked(false);
    setRevealedMap({});
    setSecondsLeft(0);
  };

  useEffect(() => {
    if (!isUnlocked || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          lockVault();
          showToast('Vault automatically locked after inactivity.', 'info');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isUnlocked, secondsLeft]);

  const loadVault = async () => {
    setLoading(true);
    try {
      const [credRes, sysRes, keyRes] = await Promise.all([
        api.get('/credentials'),
        api.get('/systems').catch(() => ({ data: { data: [] } })),
        api.get('/credentials/key-status').catch(() => ({ data: { data: null } })),
      ]);
      setCredentials(credRes.data?.data || []);
      setSystems(sysRes.data?.data || []);
      setKeyStatus(keyRes.data?.data || null);
    } catch {
      showToast('Failed to load Password Vault.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/credentials/unlock', { password: masterPwdInput });
      const { vaultToken, expiresInMinutes } = res.data.data;
      setInMemoryVaultToken(vaultToken);
      setIsUnlocked(true);
      setSecondsLeft((expiresInMinutes || 5) * 60);
      setMasterPwdInput('');
      setUnlockModalOpen(false);
      showToast('Vault unlocked. Auto-lock timer active.', 'success');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Incorrect Master Password.', 'error');
    }
  };

  const handleSetMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/credentials/master-password', masterSetupForm);
      showToast('Vault Master Password configured.', 'success');
      setMasterSetupOpen(false);
      setMasterSetupForm({ accountPassword: '', masterPassword: '' });
      refreshSession();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to update Master Password.', 'error');
    }
  };

  const handleReveal = async (id: string) => {
    if (revealedMap[id]) {
      setRevealedMap((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      return;
    }
    if (!isUnlocked) {
      setUnlockModalOpen(true);
      return;
    }
    try {
      const res = await api.post(`/credentials/${id}/reveal`);
      setRevealedMap((prev) => ({ ...prev, [id]: res.data.data }));
    } catch (err: any) {
      if (err.response?.status === 403) {
        lockVault();
        setUnlockModalOpen(true);
      }
      showToast(err.response?.data?.error || 'Unable to reveal secret.', 'error');
    }
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    showToast(`${label} copied to clipboard.`, 'info');
  };

  const handleGeneratePwd = async () => {
    try {
      const res = await api.post('/credentials/generate-password');
      setForm((prev) => ({ ...prev, password: res.data.data.password }));
    } catch {
      showToast('Failed to generate password.', 'error');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '', systemId: '', category: 'Website Admin', serviceProvider: '',
      loginUrl: '', username: '', email: '', password: '', apiKey: '', secretKey: '',
      expirationDate: '', handoverStatus: 'Under LOOL Control', notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (c: CredentialItem) => {
    setEditing(c);
    setForm({
      title: c.title,
      systemId: c.systemId || '',
      category: c.category,
      serviceProvider: c.serviceProvider || '',
      loginUrl: c.loginUrl || '',
      username: c.username || '',
      email: c.email || '',
      password: '',
      apiKey: '',
      secretKey: '',
      expirationDate: c.expirationDate || '',
      handoverStatus: c.handoverStatus,
      notes: c.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const sys = systems.find((s) => s._id === form.systemId);
      const payload = { ...form, systemName: sys?.name || '' };
      if (editing) {
        await api.put(`/credentials/${editing._id}`, payload);
        showToast('Credential updated & re-encrypted.', 'success');
      } else {
        await api.post('/credentials', payload);
        showToast('Credential encrypted & stored in Vault.', 'success');
      }
      setFormOpen(false);
      loadVault();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to save credential.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/credentials/${deleteTarget._id}`);
      showToast('Credential removed from Vault.', 'info');
      setDeleteTarget(null);
      loadVault();
    } catch {
      showToast('Failed to delete credential.', 'error');
    }
  };

  const strength = useMemo(() => evaluateStrength(form.password), [form.password]);

  const filtered = credentials.filter((c) => {
    const matchCat = !categoryFilter || c.category === categoryFilter;
    const matchSys = !systemFilter || c.systemId === systemFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || [c.title, c.serviceProvider, c.username, c.email, c.systemName].some((v) => String(v || '').toLowerCase().includes(q));
    return matchCat && matchSys && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">
            Secure Password & Credentials Vault
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            AES-256-GCM authenticated encryption · Audited secret access · Automatic inactivity lock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setMasterSetupOpen(true)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-xs font-semibold hover:border-[#1264D8]"
          >
            {user?.hasMasterPassword ? 'Update Master Password' : 'Set Master Password'}
          </button>

          {isUnlocked ? (
            <button
              onClick={lockVault}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold font-mono"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlocked ({Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}) · Lock</span>
            </button>
          ) : (
            <button
              onClick={() => setUnlockModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#071B3A] dark:bg-[#16B8E8] text-white dark:text-[#071B3A] text-xs font-semibold"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Unlock Vault</span>
            </button>
          )}

          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1264D8] hover:bg-[#0F53B6] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Credential</span>
          </button>
        </div>
      </div>

      {/* Key Backup & Recovery Advisory */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="flex items-start gap-3">
          {keyStatus?.isPersistentKeyConfigured ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-[#FF9417] shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold text-[#071B3A] dark:text-white">
              Key Management: {keyStatus?.keySource || 'AES-256-GCM Server Key'}
            </div>
            <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              Encryption keys are never stored in MongoDB. Back up <span className="font-mono">VAULT_ENCRYPTION_KEY</span> securely in an offline password manager or cloud secret vault—losing the key makes encrypted credentials unrecoverable.
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search credential title, provider, username..."
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm"
        >
          <option value="">All Categories</option>
          {VAULT_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
        </select>
        <select
          value={systemFilter}
          onChange={(e) => setSystemFilter(e.target.value)}
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm"
        >
          <option value="">All Systems</option>
          {systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
        </select>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No credentials stored yet"
          description="Store website logins, database credentials, API keys, and hosting secrets safely with AES-256-GCM encryption."
          actionLabel="Add Credential"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((cred) => {
            const revealed = revealedMap[cred._id];
            return (
              <div
                key={cred._id}
                className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {cred.category}{cred.systemName ? ` · ${cred.systemName}` : ''}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#071B3A] dark:text-white">
                      {cred.title}
                    </h3>
                  </div>
                  <StatusText status={cred.handoverStatus} />
                </div>

                <div className="text-xs space-y-1.5 font-mono bg-[#F3F6FA] dark:bg-[#071B3A] p-3 rounded-lg border border-slate-200/70 dark:border-[#1B3A6B]">
                  {cred.username && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">User: <strong className="text-[#071B3A] dark:text-white">{cred.username}</strong></span>
                      <button onClick={() => handleCopy(cred.username!, 'Username')} className="text-[#1264D8] dark:text-[#16B8E8] hover:underline inline-flex items-center gap-1">
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                  )}
                  {cred.hasPassword && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 truncate">
                        Pass: <strong className="text-[#071B3A] dark:text-white">{revealed?.password ?? '••••••••••••'}</strong>
                      </span>
                      <div className="inline-flex items-center gap-2 shrink-0">
                        <button onClick={() => handleReveal(cred._id)} className="text-[#1264D8] dark:text-[#16B8E8] hover:underline inline-flex items-center gap-1">
                          {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{revealed ? 'Hide' : 'Reveal'}</span>
                        </button>
                        {revealed?.password && (
                          <button onClick={() => handleCopy(revealed.password!, 'Password')} className="text-emerald-600 hover:underline inline-flex items-center gap-1">
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {revealed?.apiKey && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-[#1B3A6B]">
                      <span className="text-slate-500 truncate">API Key: <strong className="text-[#071B3A] dark:text-white">{revealed.apiKey}</strong></span>
                      <button onClick={() => handleCopy(revealed.apiKey!, 'API Key')} className="text-emerald-600 hover:underline">Copy</button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{cred.expirationDate ? `Exp: ${cred.expirationDate}` : cred.serviceProvider || 'Encrypted'}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEdit(cred)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] hover:border-[#1264D8]"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setDeleteTarget(cred)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600 hover:border-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Unlock Modal */}
      <Modal open={unlockModalOpen} onClose={() => setUnlockModalOpen(false)} title="Unlock Password Vault" maxWidth="max-w-md">
        <form onSubmit={handleUnlock} className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Enter your {user?.hasMasterPassword ? 'Vault Master Password' : 'Account Password'} to reveal decrypted credentials. Access is logged and auto-locks after inactivity.
          </p>
          <input
            autoFocus
            required
            type="password"
            value={masterPwdInput}
            onChange={(e) => setMasterPwdInput(e.target.value)}
            placeholder="Enter Master Password"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUnlockModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" /> Unlock
            </button>
          </div>
        </form>
      </Modal>

      {/* Set/Update Master Password Modal */}
      <Modal open={masterSetupOpen} onClose={() => setMasterSetupOpen(false)} title="Configure Vault Master Password" maxWidth="max-w-md">
        <form onSubmit={handleSetMasterPassword} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Current Login Password</label>
            <input
              required
              type="password"
              value={masterSetupForm.accountPassword}
              onChange={(e) => setMasterSetupForm({ ...masterSetupForm, accountPassword: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Master Password (min 8 chars)</label>
            <input
              required
              minLength={8}
              type="password"
              value={masterSetupForm.masterPassword}
              onChange={(e) => setMasterSetupForm({ ...masterSetupForm, masterPassword: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMasterSetupOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Master Password</button>
          </div>
        </form>
      </Modal>

      {/* Add/Edit Credential Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Encrypted Credential' : 'Add Encrypted Credential'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Credential Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">
                {VAULT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Related System</label>
              <select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">
                <option value="">-- Optional --</option>
                {systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Handover Status</label>
              <select value={form.handoverStatus} onChange={(e) => setForm({ ...form, handoverStatus: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">
                <option value="Under LOOL Control">Under LOOL Control</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Transferred">Transferred</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Service Provider</label>
              <input value={form.serviceProvider} onChange={(e) => setForm({ ...form, serviceProvider: e.target.value })} placeholder="MongoDB Atlas, Namecheap, Render..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Login URL</label>
              <input value={form.loginUrl} onChange={(e) => setForm({ ...form, loginUrl: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Username</label>
              <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">{editing ? 'New Password (leave blank to keep existing)' : 'Password'}</label>
              <button type="button" onClick={handleGeneratePwd} className="inline-flex items-center gap-1 text-xs font-semibold text-[#1264D8] dark:text-[#16B8E8] hover:underline">
                <RefreshCw className="w-3 h-3" /> Generate Strong Password
              </button>
            </div>
            <input
              type="text"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono"
            />
            {form.password && (
              <div className="text-xs mt-1 text-slate-500">
                Strength: <strong className={strength.score >= 3 ? 'text-emerald-600' : 'text-[#FF9417]'}>{strength.label}</strong>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">API Key (Encrypted)</label>
              <input value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Expiration Date</label>
              <input type="date" value={form.expirationDate} onChange={(e) => setForm({ ...form, expirationDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Encrypt & Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Credential"
        message={`Permanently remove "${deleteTarget?.title}" from the Password Vault?`}
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
