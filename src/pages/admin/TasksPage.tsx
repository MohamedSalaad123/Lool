import React, { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { Modal, TableSkeleton } from '../../components/UiPrimitives';
import { useToast } from '../../contexts/ToastContext';
import { api } from '../../services/api';
import type { SystemItem, TaskItem, TaskStatus } from '../../types';

const COLUMNS: TaskStatus[] = ['To Do', 'In Progress', 'Review', 'Completed'];

export function TasksPage() {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [systems, setSystems] = useState<SystemItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '', description: '', systemId: '', assignedToName: '',
    priority: 'Medium' as TaskItem['priority'],
    deadline: '', status: 'To Do' as TaskStatus,
  });

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, sRes] = await Promise.all([api.get('/tasks'), api.get('/systems').catch(() => ({ data: { data: [] } }))]);
      setTasks(tRes.data?.data || []);
      setSystems(sRes.data?.data || []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = systems.find((s) => s._id === form.systemId);
    try {
      await api.post('/tasks', { ...form, systemName: sys?.name || '' });
      showToast('Task created.', 'success');
      setModalOpen(false);
      setForm({ title: '', description: '', systemId: '', assignedToName: '', priority: 'Medium', deadline: '', status: 'To Do' });
      load();
    } catch { showToast('Failed to create task.', 'error'); }
  };

  const moveTask = async (taskId: string, nextStatus: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status: nextStatus } : t)));
    await api.put(`/tasks/${taskId}`, { status: nextStatus });
  };

  const filtered = tasks.filter((t) => {
    const q = search.trim().toLowerCase();
    return !q || [t.title, t.systemName, t.assignedToName].some((v) => String(v || '').toLowerCase().includes(q));
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#071B3A] dark:text-white">Project & Task Kanban</h1>
          <p className="text-xs text-slate-500 mt-0.5">Drag and drop tasks across workflow stages or filter by project.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Add Task
        </button>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filter tasks by title, system, or assignee..."
        className="w-full max-w-md px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-sm"
      />

      {loading ? <TableSkeleton /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col);
            return (
              <div
                key={col}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedId) {
                    moveTask(draggedId, col);
                    setDraggedId(null);
                  }
                }}
                className="p-4 rounded-xl border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] min-h-[340px] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#132F5C]">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#071B3A] dark:text-white">{col}</span>
                  <span className="font-mono text-xs text-slate-500">{colTasks.length}</span>
                </div>

                {colTasks.map((task) => {
                  const isOverdue = task.status !== 'Completed' && task.deadline && task.deadline < today;
                  return (
                    <div
                      key={task._id}
                      draggable
                      onDragStart={() => setDraggedId(task._id)}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1B3A6B] bg-[#F3F6FA] dark:bg-[#071B3A] cursor-grab space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[#071B3A] dark:text-white">{task.title}</span>
                        <button onClick={async () => { await api.delete(`/tasks/${task._id}`); load(); }} className="text-slate-400 hover:text-red-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {task.priority} · {task.systemName || 'General'}
                      </div>
                      {task.deadline && (
                        <div className={`text-[11px] font-mono inline-flex items-center gap-1 ${isOverdue ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                          {isOverdue && <AlertTriangle className="w-3 h-3" />}
                          <span>Due {task.deadline}</span>
                        </div>
                      )}
                      <select
                        value={task.status}
                        onChange={(e) => moveTask(task._id, e.target.value as TaskStatus)}
                        className="w-full mt-1 px-2 py-1 rounded border border-slate-200 dark:border-[#1B3A6B] bg-white dark:bg-[#0B2247] text-[11px]"
                      >
                        {COLUMNS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Task">
        <form onSubmit={handleCreate} className="space-y-4">
          <div><label className="block text-xs font-semibold mb-1">Task Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className="block text-xs font-semibold mb-1">System</label><select value={form.systemId} onChange={(e) => setForm({ ...form, systemId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm"><option value="">-- Optional --</option>{systems.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as any })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm">{['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
            <div><label className="block text-xs font-semibold mb-1">Deadline</label><input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm font-mono" /></div>
          </div>
          <div><label className="block text-xs font-semibold mb-1">Assigned Employee</label><input value={form.assignedToName} onChange={(e) => setForm({ ...form, assignedToName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1B3A6B] bg-white dark:bg-[#071B3A] text-sm" /></div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B3A6B]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1264D8] text-white text-xs font-semibold">Create Task</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
