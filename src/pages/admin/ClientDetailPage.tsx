import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { StatusText, TableSkeleton } from '../../components/UiPrimitives';
import { api } from '../../services/api';

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api.get(`/clients/${id}`).then((res) => setData(res.data?.data)).finally(() => setLoading(false));
  }, [id]);

  if (loading) return <TableSkeleton />;
  if (!data?.client) return <p className="text-sm text-slate-500">Client not found.</p>;

  const { client, systems, payments, stats } = data;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/admin/clients" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#1264D8] mb-2">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Clients
        </Link>
        <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">{client.clientName}</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {client.companyName || client.clientType} · {client.email} · {client.phone}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total Projects', val: stats.totalProjects },
          { label: 'Active', val: stats.activeProjects },
          { label: 'Completed', val: stats.completedProjects },
          { label: 'Handed Over', val: stats.handedOverProjects },
          { label: 'Project Value', val: `$${stats.totalValue.toLocaleString()}` },
          { label: 'Amount Paid', val: `$${stats.amountPaid.toLocaleString()}` },
          { label: 'Remaining', val: `$${stats.remainingBalance.toLocaleString()}` },
        ].map((card) => (
          <div key={card.label} className="p-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
            <div className="text-[11px] text-slate-500">{card.label}</div>
            <div className="font-mono text-lg font-bold mt-1 tabular-nums">{card.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <h2 className="text-sm font-bold mb-4">Client Systems</h2>
          {systems.length === 0 ? <p className="text-xs text-slate-500">No systems linked yet.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {systems.map((s: any) => (
                <Link key={s._id} to={`/admin/systems/${s._id}`} className="py-3 flex justify-between items-center text-sm hover:text-[#1264D8]">
                  <span>{s.name}</span>
                  <StatusText status={s.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247]">
          <h2 className="text-sm font-bold mb-4">Payment History</h2>
          {payments.length === 0 ? <p className="text-xs text-slate-500">No payments recorded yet.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {payments.map((p: any) => (
                <div key={p._id} className="py-3 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-mono font-bold">{p.receiptNumber}</div>
                    <div className="text-slate-500">{p.paymentDate} · {p.paymentMethod}</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-600">{p.amountPaid} {p.currency}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
