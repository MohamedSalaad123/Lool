import { Request, Response, Router } from 'express';
import { db } from '../db/repository.ts';
import { requireAuth } from '../middleware/auth.ts';
import { syncAutomatedReminders } from '../services/auditService.ts';

const router = Router();
router.use(requireAuth);

router.get('/dashboard/analytics', async (_req: Request, res: Response) => {
  try {
    await syncAutomatedReminders();

    const [
      systems,
      clients,
      domains,
      databases,
      hosting,
      tasks,
      handovers,
      notifications,
      activities,
      payments,
    ] = await Promise.all([
      db.find('systems', {}, { sort: { createdAt: -1 } }),
      db.find('clients'),
      db.find('domains'),
      db.find('databases'),
      db.find('hosting_services'),
      db.find('tasks'),
      db.find('handovers'),
      db.find('notifications', {}, { sort: { createdAt: -1 } }),
      db.find('activities', {}, { sort: { createdAt: -1 }, limit: 15 }),
      db.find('payments'),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const s of systems) {
      statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
    }

    const activeSystems = systems.filter((s) => ['Live', 'Maintenance'].includes(s.status)).length;
    const inDevelopment = systems.filter((s) => ['Planning', 'Development', 'Testing'].includes(s.status)).length;
    const completedSystems = systems.filter((s) => ['Ready for Delivery', 'Live', 'Handed Over'].includes(s.status)).length;
    const handedOverSystems = systems.filter((s) => s.status === 'Handed Over').length;
    const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;

    // Build monthly systems + revenue timeline from real DB dates (last 6 months)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const monthlyMap = new Map<string, { month: string; systems: number; completed: number; revenueUsd: number }>();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap.set(key, {
        month: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        systems: 0,
        completed: 0,
        revenueUsd: 0,
      });
    }

    for (const s of systems) {
      const dateStr = s.startDate || s.createdAt || '';
      const key = dateStr.slice(0, 7);
      const bucket = monthlyMap.get(key);
      if (bucket) {
        bucket.systems += 1;
        if (['Live', 'Handed Over', 'Ready for Delivery'].includes(s.status)) {
          bucket.completed += 1;
        }
      }
    }

    for (const p of payments) {
      const key = String(p.paymentDate || p.createdAt || '').slice(0, 7);
      const bucket = monthlyMap.get(key);
      if (bucket && p.currency === 'USD') {
        bucket.revenueUsd += Number(p.amountPaid) || 0;
      }
    }

    const statusDistribution = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

    const upcomingDeadlines = tasks
      .filter((t) => t.status !== 'Completed' && t.deadline)
      .sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)))
      .slice(0, 5);

    const systemsHealth = {
      total: systems.length,
      operational: systems.filter((s) => ['Live', 'Handed Over'].includes(s.status)).length,
      maintenance: systems.filter((s) => ['Planning', 'Development', 'Testing', 'Ready for Delivery', 'Maintenance'].includes(s.status)).length,
      critical: 0,
      archived: systems.filter((s) => s.status === 'Archived').length,
    };

    const domainsHealth = {
      total: domains.length,
      operational: domains.filter((d) => d.sslStatus === 'Active').length,
      maintenance: domains.filter((d) => ['Expiring Soon', 'Pending'].includes(d.sslStatus)).length,
      critical: domains.filter((d) => d.sslStatus === 'Expired').length,
      archived: 0,
    };

    const hostingHealth = {
      total: hosting.length,
      operational: hosting.filter((h) => h.status === 'Active').length,
      maintenance: hosting.filter((h) => h.status === 'Maintenance').length,
      critical: hosting.filter((h) => h.status === 'Suspended').length,
      archived: hosting.filter((h) => h.status === 'Decommissioned').length,
    };

    const databasesHealth = {
      total: databases.length,
      operational: databases.filter((d) => d.status === 'Healthy').length,
      maintenance: databases.filter((d) => ['Backup Due', 'Maintenance'].includes(d.status)).length,
      critical: 0,
      archived: databases.filter((d) => d.status === 'Archived').length,
    };

    res.json({
      success: true,
      data: {
        kpis: {
          totalSystems: systems.length,
          activeSystems,
          inDevelopment,
          completedSystems,
          handedOverSystems,
          totalClients: clients.length,
          totalDomains: domains.length,
          totalDatabases: databases.length,
          totalHosting: hosting.length,
          pendingTasks,
        },
        infrastructureHealth: {
          systems: systemsHealth,
          domains: domainsHealth,
          hosting: hostingHealth,
          databases: databasesHealth,
        },
        charts: {
          monthlyActivity: Array.from(monthlyMap.values()),
          statusDistribution,
        },
        recentSystems: systems.slice(0, 5),
        recentHandovers: handovers.slice(0, 5),
        upcomingDeadlines,
        recentNotifications: notifications.slice(0, 6),
        unreadNotificationsCount: notifications.filter((n) => !n.isRead).length,
        recentActivities: activities,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load dashboard analytics' });
  }
});

router.get('/search', async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 2) {
      res.json({ success: true, data: [] });
      return;
    }

    const user = req.user!;
    const can = (mod: string) =>
      user.role === 'Super Admin' || user.permissions.includes('all') || user.permissions.includes(mod);

    const results: Array<{ id: string; type: string; title: string; subtitle: string; link: string }> = [];

    if (can('systems')) {
      const systems = await db.find('systems');
      for (const s of systems) {
        if ([s.name, s.projectCode, s.category, s.clientName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: s._id, type: 'System', title: s.name, subtitle: `${s.projectCode} · ${s.status}`, link: `/admin/systems/${s._id}` });
        }
      }
    }

    if (can('clients')) {
      const clients = await db.find('clients');
      for (const c of clients) {
        if ([c.clientName, c.companyName, c.email, c.phone].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: c._id, type: 'Client', title: c.clientName, subtitle: c.companyName || c.clientType, link: `/admin/clients/${c._id}` });
        }
      }
    }

    if (can('domains')) {
      const domains = await db.find('domains');
      for (const d of domains) {
        if ([d.domainName, d.registrar, d.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: d._id, type: 'Domain', title: d.domainName, subtitle: `${d.registrar} · Exp ${d.expirationDate}`, link: '/admin/domains' });
        }
      }
    }

    if (can('hosting')) {
      const hosting = await db.find('hosting_services');
      for (const h of hosting) {
        if ([h.serviceName, h.provider, h.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: h._id, type: 'Hosting', title: h.serviceName, subtitle: `${h.provider} · ${h.status}`, link: '/admin/hosting' });
        }
      }
    }

    if (can('databases')) {
      const dbs = await db.find('databases');
      for (const d of dbs) {
        if ([d.databaseName, d.databaseType, d.provider, d.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: d._id, type: 'Database', title: d.databaseName, subtitle: `${d.databaseType} · ${d.provider}`, link: '/admin/databases' });
        }
      }
    }

    if (can('vault')) {
      // NEVER include plaintext passwords or secret keys in search results!
      const creds = await db.find('credentials');
      for (const c of creds) {
        if ([c.title, c.category, c.serviceProvider, c.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: c._id, type: 'Credential', title: c.title, subtitle: `${c.category} · ${c.serviceProvider || 'Vault'}`, link: '/admin/vault' });
        }
      }
    }

    if (can('tasks')) {
      const tasks = await db.find('tasks');
      for (const t of tasks) {
        if ([t.title, t.systemName, t.assignedToName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: t._id, type: 'Task', title: t.title, subtitle: `${t.status} · ${t.priority}`, link: '/admin/tasks' });
        }
      }
    }

    if (can('documents')) {
      const docs = await db.find('documents');
      for (const d of docs) {
        if ([d.title, d.fileName, d.category, d.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: d._id, type: 'Document', title: d.title, subtitle: `${d.category} · ${d.fileName}`, link: '/admin/documents' });
        }
      }
    }

    res.json({ success: true, data: results.slice(0, 25) });
  } catch {
    res.status(500).json({ success: false, error: 'Search failed' });
  }
});

router.get('/activities', async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query.limit) || 60, 200);
  const rows = await db.find('activities', {}, { sort: { createdAt: -1 }, limit });
  res.json({ success: true, data: rows });
});

router.get('/notifications', async (_req: Request, res: Response) => {
  await syncAutomatedReminders();
  const rows = await db.find('notifications', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows });
});

router.put('/notifications/read-all', async (_req: Request, res: Response) => {
  const rows = await db.find('notifications', { isRead: false });
  await Promise.all(rows.map((r) => db.updateById('notifications', r._id, { isRead: true })));
  res.json({ success: true });
});

router.put('/notifications/:id/read', async (req: Request, res: Response) => {
  const updated = await db.updateById('notifications', String(req.params.id), { isRead: true });
  res.json({ success: true, data: updated });
});

router.get('/contact-messages', async (_req: Request, res: Response) => {
  const rows = await db.find('contact_messages', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows });
});

router.put('/contact-messages/:id', async (req: Request, res: Response) => {
  const status = String(req.body?.status || 'Reviewed');
  if (!['New', 'Reviewed', 'Replied'].includes(status)) {
    res.status(400).json({ success: false, error: 'Invalid status' });
    return;
  }
  const updated = await db.updateById('contact_messages', String(req.params.id), { status });
  res.json({ success: true, data: updated });
});

export default router;
