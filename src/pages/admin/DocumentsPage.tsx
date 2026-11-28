import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Plus, Trash2 } from 'lucide-react';
import { EmptyState, Modal, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { ClientItem, DocumentItem, SystemItem } from '../../types';

const DOC_CATEGORIES = [
  'Project Documentation', 'API Documentation', 'Installation Guides',
  'Database Schemas', 'Deployment Instructions', 'Client Agreements',
  'Handover Documents', 'Screenshots', 'Project Images',
];

export function DocumentsPage() {
  const { showToast } = useToast();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Project Documentation');
  const [systemId, setSystemId] = useState('');
  const [clientId, setClientId] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [dRes, sRes, cRes] = await Promise.all([
        api.get('/documents'),
        api.get('/systems').catch(() => ({ data: { data: [] } })),
        api.get('/clients').catch(() => ({ data: { data: [] } })),
      ]);
      setDocs(dRes.data?.data || []);
      setSystems(sRes.data?.data || []);
      setClients(cRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title || file.name);
    fd.append('category', category);
    const sys = systems.find((s) => s._id === systemId);
    const cli = clients.find((c) => c._id === clientId);
    if (sys) { fd.append('systemId', sys._id); fd.append('systemName', sys.name); }
    if (cli) { fd.append('clientId', cli._id); fd.append('clientName', cli.clientName); }

    try {
      await api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      showToast('Document uploaded securely.', 'success');
      setUploadOpen(false);
      setTitle('');
      setFile(null);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Upload failed.', 'error');
    }
  };

  const handleDownload = async (doc: DocumentItem) => {
    try {
      const res = await api.get(`/documents/${doc._id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Download failed.', 'error');
    }
  };

  const filtered = docs.filter((d) => {
    const matchCat = !catFilter || d.category === catFilter;
    const q = search.trim().toLowerCase();
    const matchQ = !q || [d.title, d.fileName, d.systemName, d.clientName].some((v) => String(v || '').toLowerCase().includes(q));
    return matchCat && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Documentation & File Center</h1>
          <p className="text-xs text-slate-500 mt-0.5">Store PDFs, DOCX, XLSX, schemas, agreements, and screenshots with private access permissions.</p>
        </div>
        <button onClick={() => setUploadOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Upload Document
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm" />
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm">
          <option value="">All Categories</option>
          {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {loading ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState title="No documents uploaded" description="Upload API specs, client agreements, handover manuals, or database schemas." actionLabel="Upload Document" onAction={() => setUploadOpen(true)} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-[#1B3A6B] text-xs text-slate-500 bg-[#F3F6FA] dark:bg-[#071B3A]">
              <tr>
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">System / Client</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#132F5C]">
              {filtered.map((d) => (
                <tr key={d._id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold flex items-center gap-2"><FileText className="w-4 h-4 text-[#1264D8]" /> {d.title}</div>
                    <div className="text-xs font-mono text-slate-500">{d.fileName}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">{d.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{[d.systemName, d.clientName].filter(Boolean).join(' · ') || 'General'}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs">{Math.max(1, Math.round(d.sizeBytes / 1024))} KB</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    {d.contentPreview && <button onClick={() => setPreviewDoc(d)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]" title="Preview"><Eye className="w-3.5 h-3.5" /></button>}
                    <button onClick={() => handleDownload(d)} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B]" title="Download"><Download className="w-3.5 h-3.5" /></button>
                    <button onClick={async () => { await api.delete(`/documents/${d._id}`); load(); }} className="p-1.5 rounded border border-slate-200 dark:border-[#1B3A6B] text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Secure Document">
        <form onSubmit={handleUpload} className="space-y-4">
          <div><label className="block text-xs font-semibold mb-1">Document Title *</label><input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs font-semibold mb-1">Category</label><select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{DOC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">System</label><select value={systemId} onChange={(e) => setSystemId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">Client</label><select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{clients.map((c) => <option key={c._id} value={c._id}>{c.clientName}</option>)}</select></div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">File (PDF, DOCX, XLSX, Images, TXT, SQL, JSON · Max 10MB) *</label>
            <input required type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setUploadOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Upload</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(previewDoc)} onClose={() => setPreviewDoc(null)} title={previewDoc?.title || 'Document Preview'}>
        <pre className="p-4 rounded-lg bg-[#F3F6FA] dark:bg-[#071B3A] font-mono text-xs overflow-auto max-h-96 whitespace-pre-wrap">
          {previewDoc?.contentPreview}
        </pre>
      </Modal>
    </div>
  );
}
