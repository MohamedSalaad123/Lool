import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, HardDriveDownload, RotateCcw, ShieldCheck } from 'lucide-react';
import { ConfirmDialog, EmptyState, StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { BackupItem, NotificationItem } from '../../types';

// ======================== NOTIFICATIONS PAGE ========================
export function NotificationsPage() {
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [nRes, mRes] = await Promise.all([api.get('/notifications'), api.get('/contact-messages')]);
      setNotifications(nRes.data?.data || []);
      setMessages(mRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const markAllRead = async () => {
    await api.put('/notifications/read-all');
    showToast('All notifications marked read.', 'info');
    load();
  };

  const markRead = async (id: string) => {
    await api.put(`/notifications/${id}/read`);
    load();
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Notifications & Client Inquiries</h1>
          <p className="text-xs text-slate-500 mt-0.5">Automated expiration alerts, overdue tasks, handover notices, and public contact messages.</p>
        </div>
        <button onClick={markAllRead} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-xs font-semibold">
          <CheckCheck className="w-4 h-4 text-[#1264D8]" /> Mark All Read
        </button>
      </div>

      {loading ? <TableSkeleton /> : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-bold">System Alerts</h2>
            {notifications.length === 0 ? (
              <EmptyState title="All caught up" description="No active expiration or task alerts." />
            ) : notifications.map((n) => (
              <div key={n._id} className={`p-4 rounded-xl border ${n.isRead ? 'border-slate-200 dark:border-[#1B3A6B] opacity-75' : 'border-[#1264D8]/40 dark:border-[#16B8E8]/40'} bg-white dark:bg-[#0B2247] flex items-start justify-between gap-4`}>
                <div className="flex items-start gap-3">
                  <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.severity === 'critical' ? 'text-red-500' : 'text-[#FF9417]'}`} />
                  <div>
                    <div className="text-xs text-slate-500">{n.type}</div>
                    <div className="text-sm font-bold">{n.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                    {n.relatedLink && <Link to={n.relatedLink} className="inline-block text-xs font-semibold text-[#1264D8] mt-1 hover:underline">Open Module →</Link>}
                  </div>
                </div>
                {!n.isRead && (
                  <button onClick={() => markRead(n._id)} className="text-xs font-semibold text-[#1264D8] shrink-0">Mark Read</button>
                )}
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-sm font-bold">Public Contact Messages</h2>
            {messages.length === 0 ? (
              <EmptyState title="No contact inquiries" description="Messages submitted from the public Contact page appear here." />
            ) : messages.map((m) => (
              <div key={m._id} className="p-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-sm font-bold">{m.subject}</div>
                    <div className="text-xs text-slate-500">{m.name} · {m.email}</div>
                  </div>
                  <StatusText status={m.status} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{m.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ======================== BACKUPS PAGE ========================
export function BackupsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/backups');
      setBackups(res.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const createBackup = async (backupType: 'Manual' | 'Scheduled') => {
    setCreating(true);
    try {
      await api.post('/backups', { backupType });
      showToast('Encrypted backup created and SHA-256 checksum verified.', 'success');
      load();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Backup failed.', 'error');
    } finally { setCreating(false); }
  };

  const confirmRestore = async () => {
    if (!restoreTarget) return;
    try {
      await api.post(`/backups/${restoreTarget._id}/restore`);
      showToast('Backup integrity verified and database restored.', 'success');
      setRestoreTarget(null);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Restore failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Backup & Restore Center</h1>
          <p className="text-xs text-slate-500 mt-0.5">Encrypted backups stored separately from the database with SHA-256 integrity verification.</p>
        </div>
        <button disabled={creating} onClick={() => createBackup('Manual')} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] disabled:opacity-60 text-white text-xs font-semibold">
          <HardDriveDownload className="w-4 h-4" /> {creating ? 'Creating & Verifying...' : 'Run Verified Backup'}
        </button>
      </div>

      {loading ? <TableSkeleton /> : backups.length === 0 ? (
        <EmptyState title="No verified backups yet" description="Create an encrypted snapshot of all workspace collections stored in isolated backup storage." actionLabel="Run Verified Backup" onAction={() => createBackup('Manual')} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4">Archive Name</th>
                <th className="py-3 px-4">Records</th>
                <th className="py-3 px-4">SHA-256 Checksum</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {backups.map((b) => (
                <tr key={b._id}>
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-bold">{b.backupName}</div>
                    <div className="text-[11px] text-slate-500">{b.backupType} · {b.createdBy}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{b.recordsCount} docs ({b.collectionsCount} cols)</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{b.checksumSha256.slice(0, 16)}...</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <ShieldCheck className="w-3.5 h-3.5" /> {b.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {user?.role === 'Super Admin' && (
                      <button onClick={() => setRestoreTarget(b)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#1B3A6B] text-xs font-semibold hover:border-[#FF9417]">
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Verify & Restore Backup"
        message={`Verify SHA-256 checksum and restore collections from "${restoreTarget?.backupName}"? Active user sessions will be preserved.`}
        destructive
        onConfirm={confirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
