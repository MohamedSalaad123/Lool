import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Modal } from '../../components/UiPrimitives';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';

const MODULE_PERMISSIONS = [
  'systems', 'clients', 'vault', 'handovers', 'domains',
  'hosting', 'databases', 'tasks', 'documents', 'finance', 'backups',
];

export function SettingsPage() {
  const { user, refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const { lang, setLang } = useLanguage();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'profile' | 'security' | 'company' | 'users'>('profile');
  const [profileForm, setProfileForm] = useState({ fullName: user?.fullName || '', phone: user?.phone || '', bio: user?.bio || '' });
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [twoFaSetup, setTwoFaSetup] = useState<{ qrDataUrl: string; manualKey: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);

  const [company, setCompany] = useState<any>({});
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    fullName: '', email: '', password: '', role: 'Employee' as 'Super Admin' | 'Admin' | 'Employee',
    permissions: ['systems', 'tasks'] as string[],
  });

  useEffect(() => {
    api.get('/auth/sessions').then((res) => setSessions(res.data?.data || [])).catch(() => {});
    api.get('/settings').then((res) => setCompany(res.data?.data || {})).catch(() => {});
    if (user?.role === 'Super Admin' || user?.role === 'Admin') {
      api.get('/users').then((res) => setUsersList(res.data?.data || [])).catch(() => {});
    }
  }, [user?.role]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/auth/profile', profileForm);
    showToast('Profile saved.', 'success');
    refreshSession();
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', pwdForm);
      showToast('Password updated.', 'success');
      setPwdForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) { showToast(err.response?.data?.error || 'Password update failed.', 'error'); }
  };

  const start2FA = async () => {
    const res = await api.post('/auth/2fa/setup');
    setTwoFaSetup(res.data?.data);
  };

  const enable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/2fa/enable', { code: twoFaCode });
      showToast('Two-Factor Authentication enabled.', 'success');
      setTwoFaSetup(null);
      setTwoFaCode('');
      refreshSession();
    } catch (err: any) { showToast(err.response?.data?.error || 'Invalid code.', 'error'); }
  };

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/settings', company);
    showToast('Company settings updated.', 'success');
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      showToast('Staff user created.', 'success');
      setUserModal(false);
      setNewUser({ fullName: '', email: '', password: '', role: 'Employee', permissions: ['systems', 'tasks'] });
      const res = await api.get('/users');
      setUsersList(res.data?.data || []);
    } catch (err: any) { showToast(err.response?.data?.error || 'Failed to create user.', 'error'); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Workspace Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">Manage profile, 2FA security, sessions, appearance, company details, and RBAC users.</p>
      </div>

      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-white dark:bg-[#0B2247] border border-slate-200 dark:border-[#1B3A6B] w-fit">
        {(['profile', 'security', 'company', ...(user?.role === 'Super Admin' ? ['users'] : [])] as const).map((tKey) => (
          <button
            key={tKey}
            onClick={() => setTab(tKey as any)}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
              tab === tKey ? 'bg-[#1264D8] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tKey}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveProfile} className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-4">
            <h2 className="text-sm font-bold">Profile Details</h2>
            <div><label className="block text-xs font-semibold mb-1">Full Name</label><input value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Phone</label><input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Bio</label><textarea rows={3} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Profile</button>
          </form>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-5">
            <h2 className="text-sm font-bold">Appearance & Language Preferences</h2>
            <div>
              <label className="block text-xs font-semibold mb-2">Theme Mode</label>
              <div className="flex gap-2">
                <button onClick={() => setTheme('light')} className={`px-4 py-2 rounded-lg border text-xs font-semibold ${theme === 'light' ? 'bg-[#1264D8] text-white border-[#1264D8]' : 'border-slate-300 dark:border-[#1B3A6B]'}`}>Light Mode</button>
                <button onClick={() => setTheme('dark')} className={`px-4 py-2 rounded-lg border text-xs font-semibold ${theme === 'dark' ? 'bg-[#1264D8] text-white border-[#1264D8]' : 'border-slate-300 dark:border-[#1B3A6B]'}`}>Dark Mode</button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-2">Interface Language</label>
              <div className="flex gap-2">
                <button onClick={() => setLang('en')} className={`px-4 py-2 rounded-lg border text-xs font-semibold ${lang === 'en' ? 'bg-[#1264D8] text-white border-[#1264D8]' : 'border-slate-300 dark:border-[#1B3A6B]'}`}>English</button>
                <button onClick={() => setLang('so')} className={`px-4 py-2 rounded-lg border text-xs font-semibold ${lang === 'so' ? 'bg-[#1264D8] text-white border-[#1264D8]' : 'border-slate-300 dark:border-[#1B3A6B]'}`}>Af-Soomaali</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={changePassword} className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-4">
            <h2 className="text-sm font-bold">Change Account Password</h2>
            <div><label className="block text-xs font-semibold mb-1">Current Password</label><input required type="password" value={pwdForm.currentPassword} onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">New Password (min 8 chars)</label><input required minLength={8} type="password" value={pwdForm.newPassword} onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Update Password</button>
          </form>

          <div className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">TOTP Two-Factor Authentication</h2>
              <span className="text-xs font-semibold text-[#1264D8]">{user?.twoFactorEnabled ? 'Enabled' : 'Not Enabled'}</span>
            </div>
            {!user?.twoFactorEnabled && !twoFaSetup && (
              <button onClick={start2FA} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" /> Enable 2FA Authenticator
              </button>
            )}
            {twoFaSetup && (
              <form onSubmit={enable2FA} className="space-y-3">
                <img src={twoFaSetup.qrDataUrl} alt="2FA QR Code" className="w-40 h-40 rounded-lg border border-slate-200 bg-white p-2" />
                <div className="text-xs font-mono text-slate-500">Manual Key: {twoFaSetup.manualKey}</div>
                <div className="flex gap-2">
                  <input required maxLength={6} value={twoFaCode} onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono w-36" />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Verify & Enable</button>
                </div>
              </form>
            )}
            <div className="pt-4 border-t border-slate-100 dark:border-[#132F5C]">
              <h3 className="text-xs font-bold mb-2">Active Sessions ({sessions.length})</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {sessions.map((s) => (
                  <div key={s._id} className="flex items-center justify-between text-xs p-2 rounded bg-[#F3F6FA] dark:bg-[#071B3A]">
                    <span className="truncate max-w-[200px]">{s.userAgent || 'Browser Session'}</span>
                    <button onClick={async () => { await api.delete(`/auth/sessions/${s._id}`); setSessions((prev) => prev.filter((x) => x._id !== s._id)); }} className="text-red-600 font-semibold">Revoke</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'company' && (
        <form onSubmit={saveCompany} className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] space-y-4 max-w-2xl">
          <h2 className="text-sm font-bold">Company Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Company Name</label><input value={company.companyName || ''} onChange={(e) => setCompany({ ...company, companyName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Official Email</label><input value={company.companyEmail || ''} onChange={(e) => setCompany({ ...company, companyEmail: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Phone / WhatsApp</label><input value={company.companyPhone || ''} onChange={(e) => setCompany({ ...company, companyPhone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Default Currency</label><select value={company.defaultCurrency || 'USD'} onChange={(e) => setCompany({ ...company, defaultCurrency: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="USD">USD</option><option value="SOS">SOS</option></select></div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Company Settings</button>
        </form>
      )}

      {tab === 'users' && user?.role === 'Super Admin' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold">Authorized Personnel & RBAC Roles</h2>
            <button onClick={() => setUserModal(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
              <UserPlus className="w-4 h-4" /> Add Staff User
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
                <tr><th className="py-3 px-4">User</th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Permissions</th><th className="py-3 px-4 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
                {usersList.map((u) => (
                  <tr key={u._id}>
                    <td className="py-3 px-4"><div className="font-semibold">{u.fullName}</div><div className="text-xs text-slate-500">{u.email}</div></td>
                    <td className="py-3 px-4 text-xs font-semibold">{u.role}</td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500">{(u.permissions || []).join(', ')}</td>
                    <td className="py-3 px-4 text-right">
                      {u._id !== user._id && (
                        <button onClick={async () => { await api.delete(`/users/${u._id}`); setUsersList((prev) => prev.filter((x) => x._id !== u._id)); }} className="text-red-600 p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Create Authorized Staff Account">
        <form onSubmit={createUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Full Name *</label><input required value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Email *</label><input required type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Temporary Password (min 8 chars) *</label><input required minLength={8} type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
            <div><label className="block text-xs font-semibold mb-1">Role</label><select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="Employee">Employee</option><option value="Admin">Admin</option><option value="Super Admin">Super Admin</option></select></div>
          </div>
          {newUser.role !== 'Super Admin' && (
            <div>
              <label className="block text-xs font-semibold mb-2">Assigned Module Permissions</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MODULE_PERMISSIONS.map((perm) => (
                  <label key={perm} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={newUser.permissions.includes(perm)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...newUser.permissions, perm]
                          : newUser.permissions.filter((p) => p !== perm);
                        setNewUser({ ...newUser, permissions: next });
                      }}
                    />
                    <span className="capitalize">{perm}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold inline-flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
