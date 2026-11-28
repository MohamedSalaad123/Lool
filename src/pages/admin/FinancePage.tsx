import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { EmptyState, Modal, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { ClientItem, PaymentItem, SystemItem } from '../../types';

export function FinancePage() {
  const { showToast } = useToast();
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [summary, setSummary] = useState({ totalUsdPaid: 0, totalSosPaid: 0, outstandingUsd: 0 });
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [printingReceipt, setPrintingReceipt] = useState<PaymentItem | null>(null);

  const [form, setForm] = useState({
    clientId: '', systemId: '', projectPrice: 0, amountPaid: 0,
    currency: 'USD' as 'USD' | 'SOS',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer', notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, cRes, sRes] = await Promise.all([
        api.get('/payments'),
        api.get('/clients').catch(() => ({ data: { data: [] } })),
        api.get('/systems').catch(() => ({ data: { data: [] } })),
      ]);
      setPayments(pRes.data?.data?.payments || []);
      setSummary(pRes.data?.data?.summary || { totalUsdPaid: 0, totalSosPaid: 0, outstandingUsd: 0 });
      setClients(cRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cli = clients.find((c) => c._id === form.clientId);
    const sys = systems.find((s) => s._id === form.systemId);
    if (!cli) { showToast('Please select a client.', 'error'); return; }
    try {
      await api.post('/payments', {
        ...form,
        clientName: cli.clientName,
        systemName: sys?.name || '',
        projectPrice: Number(form.projectPrice),
        amountPaid: Number(form.amountPaid),
      });
      showToast('Payment recorded.', 'success');
      setModalOpen(false);
      load();
    } catch (err: any) { showToast(err.response?.data?.error || 'Failed to record payment.', 'error'); }
  };

  const chartData = payments.slice(0, 8).reverse().map((p) => ({
    date: p.paymentDate,
    amount: p.currency === 'USD' ? p.amountPaid : 0,
  }));

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Project Finance & Receipts</h1>
          <p className="text-xs text-slate-500 mt-0.5">Track USD and SOS project payments, outstanding balances, and printable receipts.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Record Payment
        </button>
      </div>

      {printingReceipt && (
        <div className="hidden print:block p-8 bg-white text-[#071B3A] border border-slate-300 rounded-xl space-y-4">
          <h2 className="text-2xl font-bold">LOOL TECHNOLOGY CENTER — Official Payment Receipt</h2>
          <div className="font-mono text-sm">Receipt #: {printingReceipt.receiptNumber}</div>
          <hr />
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><strong>Client:</strong> {printingReceipt.clientName}</div>
            <div><strong>System:</strong> {printingReceipt.systemName || 'Software Services'}</div>
            <div><strong>Payment Date:</strong> {printingReceipt.paymentDate}</div>
            <div><strong>Method:</strong> {printingReceipt.paymentMethod}</div>
            <div><strong>Project Price:</strong> {printingReceipt.projectPrice.toLocaleString()} {printingReceipt.currency}</div>
            <div><strong>Amount Paid:</strong> {printingReceipt.amountPaid.toLocaleString()} {printingReceipt.currency}</div>
            <div><strong>Remaining Balance:</strong> {printingReceipt.remainingBalance.toLocaleString()} {printingReceipt.currency}</div>
          </div>
        </div>
      )}

      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <div className="text-xs text-slate-500">Total Revenue Collected (USD)</div>
          <div className="font-mono text-2xl font-bold text-emerald-600 mt-1 tabular-nums">${summary.totalUsdPaid.toLocaleString()}</div>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <div className="text-xs text-slate-500">Total Collected (SOS)</div>
          <div className="font-mono text-2xl font-bold mt-1 tabular-nums">{summary.totalSosPaid.toLocaleString()} SOS</div>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <div className="text-xs text-slate-500">Outstanding Balance (USD)</div>
          <div className="font-mono text-2xl font-bold text-[#FF9417] mt-1 tabular-nums">${summary.outstandingUsd.toLocaleString()}</div>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="no-print p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <h2 className="text-sm font-bold mb-4">Recent Revenue Trend (USD)</h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748B" />
                <YAxis tick={{ fontSize: 11 }} stroke="#64748B" />
                <Tooltip />
                <Bar dataKey="amount" fill="#1264D8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {loading ? <TableSkeleton /> : payments.length === 0 ? (
        <EmptyState title="No payments recorded" description="Record client invoices and payments in USD or SOS." actionLabel="Record Payment" onAction={() => setModalOpen(true)} />
      ) : (
        <div className="no-print rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Client / System</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {payments.map((p) => (
                <tr key={p._id}>
                  <td className="py-3 px-4 font-mono text-xs font-bold">{p.receiptNumber}</td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-semibold text-sm">{p.clientName}</div>
                    <div className="text-slate-500">{p.systemName || p.paymentMethod}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{p.paymentDate}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600">{p.amountPaid.toLocaleString()} {p.currency}</td>
                  <td className="py-3 px-4 text-right font-mono text-[#FF9417]">{p.remainingBalance.toLocaleString()} {p.currency}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button onClick={() => { setPrintingReceipt(p); setTimeout(() => window.print(), 100); }} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]" title="Print Receipt"><Printer className="w-3.5 h-3.5" /></button>
                    <button onClick={async () => { await api.delete(`/payments/${p._id}`); load(); }} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Client Payment">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Client *</label><select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Select Client --</option>{clients.map((c) => <option key={c._id} value={c._id}>{c.clientName}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">System</label><select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Currency</label><select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="USD">USD</option><option value="SOS">SOS</option></select></div>
            <div><label className="block text-xs font-semibold mb-1">Project Price *</label><input required type="number" min={0} value={form.projectPrice} onChange={(e) => setForm({ ...form, projectPrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
            <div><label className="block text-xs font-semibold mb-1">Amount Paid *</label><input required type="number" min={0} value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Payment Date *</label><input required type="date" value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
            <div><label className="block text-xs font-semibold mb-1">Method</label><select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{['Bank Transfer', 'EVC Plus', 'Zaad', 'Card', 'Cash', 'Other'].map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Save Payment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
