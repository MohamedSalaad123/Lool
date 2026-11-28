import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { db } from '../db/repository.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { logActivity } from '../services/auditService.ts';
import { encryptSecret, sanitizeUrl } from '../utils/crypto.ts';

const router = Router();
router.use(requireAuth);

// ======================== CLIENTS CRM ========================
router.get('/clients', requirePermission('clients'), async (req: Request, res: Response) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const type = String(req.query.type || '').trim();
    const [clients, systems, payments] = await Promise.all([
      db.find('clients', type ? { clientType: type } : {}, { sort: { createdAt: -1 } }),
      db.find('systems'),
      db.find('payments'),
    ]);

    const enriched = clients
      .filter((c) => !search || [c.clientName, c.companyName, c.email, c.phone].some((v) => String(v || '').toLowerCase().includes(search)))
      .map((c) => {
        const clientSystems = systems.filter((s) => s.clientId === c._id);
        const clientPayments = payments.filter((p) => p.clientId === c._id);
        const totalValue = clientSystems.reduce((sum, s) => sum + (Number(s.projectValue) || 0), 0);
        const amountPaid = clientPayments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
        return {
          ...c,
          stats: {
            totalProjects: clientSystems.length,
            activeProjects: clientSystems.filter((s) => ['Planning', 'Development', 'Testing', 'Live'].includes(s.status)).length,
            completedProjects: clientSystems.filter((s) => ['Ready for Delivery', 'Live', 'Handed Over'].includes(s.status)).length,
            handedOverProjects: clientSystems.filter((s) => s.status === 'Handed Over').length,
            totalValue,
            amountPaid,
            remainingBalance: Math.max(0, totalValue - amountPaid),
          },
        };
      });

    res.json({ success: true, data: enriched });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch clients' });
  }
});

router.get('/clients/:id', requirePermission('clients'), async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const client = await db.findById('clients', id);
  if (!client) {
    res.status(404).json({ success: false, error: 'Client not found' });
    return;
  }
  const [systems, payments, documents] = await Promise.all([
    db.find('systems', { clientId: id }),
    db.find('payments', { clientId: id }),
    db.find('documents', { clientId: id }),
  ]);
  const totalValue = systems.reduce((sum, s) => sum + (Number(s.projectValue) || 0), 0);
  const amountPaid = payments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
  res.json({
    success: true,
    data: {
      client,
      systems,
      payments,
      documents,
      stats: {
        totalProjects: systems.length,
        activeProjects: systems.filter((s) => ['Planning', 'Development', 'Testing', 'Live'].includes(s.status)).length,
        completedProjects: systems.filter((s) => ['Ready for Delivery', 'Live', 'Handed Over'].includes(s.status)).length,
        handedOverProjects: systems.filter((s) => s.status === 'Handed Over').length,
        totalValue,
        amountPaid,
        remainingBalance: Math.max(0, totalValue - amountPaid),
      },
    },
  });
});

const clientSchema = z.object({
  clientName: z.string().trim().min(2).max(160),
  companyName: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(60).optional().default(''),
  whatsapp: z.string().trim().max(60).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  country: z.string().trim().max(100).optional().default('Somalia'),
  clientType: z.enum(['Enterprise', 'SME', 'Government', 'Startup', 'Individual']).default('SME'),
  registrationDate: z.string().optional().default(''),
  notes: z.string().max(4000).optional().default(''),
});

router.post('/clients', requirePermission('clients'), async (req: Request, res: Response) => {
  const parsed = clientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Valid client name is required.' });
    return;
  }
  const created = await db.create('clients', { ...parsed.data, createdBy: req.user!._id });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Added Client',
    module: 'clients',
    entityId: created._id,
    entityName: created.clientName,
  });
  res.status(201).json({ success: true, data: created });
});

router.put('/clients/:id', requirePermission('clients'), async (req: Request, res: Response) => {
  const parsed = clientSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid client update data.' });
    return;
  }
  const updated = await db.updateById('clients', String(req.params.id), parsed.data);
  if (!updated) {
    res.status(404).json({ success: false, error: 'Client not found' });
    return;
  }
  res.json({ success: true, data: updated });
});

router.delete('/clients/:id', requirePermission('clients'), async (req: Request, res: Response) => {
  await db.deleteById('clients', String(req.params.id));
  res.json({ success: true });
});

// ======================== DOMAINS ========================
const domainSchema = z.object({
  domainName: z.string().trim().min(3).max(200),
  systemId: z.string().optional().default(''),
  systemName: z.string().optional().default(''),
  registrar: z.string().trim().min(2).max(120),
  registrarUrl: z.string().optional().default(''),
  purchaseDate: z.string().optional().default(''),
  expirationDate: z.string().trim().min(4),
  renewalCost: z.number().min(0).optional().default(0),
  dnsProvider: z.string().optional().default('Cloudflare'),
  nameservers: z.array(z.string()).optional().default([]),
  sslStatus: z.enum(['Active', 'Expiring Soon', 'Expired', 'Pending']).default('Active'),
  sslExpirationDate: z.string().optional().default(''),
  autoRenewal: z.boolean().optional().default(true),
  notes: z.string().max(2000).optional().default(''),
});

router.get('/domains', requirePermission('domains'), async (req: Request, res: Response) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const rows = await db.find('domains', {}, { sort: { expirationDate: 1 } });
  const filtered = search
    ? rows.filter((r) => [r.domainName, r.registrar, r.systemName, r.dnsProvider].some((v) => String(v || '').toLowerCase().includes(search)))
    : rows;
  res.json({ success: true, data: filtered });
});

router.post('/domains', requirePermission('domains'), async (req: Request, res: Response) => {
  const parsed = domainSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Domain name, registrar, and expiration date are required.' });
    return;
  }
  const created = await db.create('domains', {
    ...parsed.data,
    registrarUrl: sanitizeUrl(parsed.data.registrarUrl),
  });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Added Domain',
    module: 'domains',
    entityId: created._id,
    entityName: created.domainName,
  });
  res.status(201).json({ success: true, data: created });
});

router.put('/domains/:id', requirePermission('domains'), async (req: Request, res: Response) => {
  const parsed = domainSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid domain update payload' });
    return;
  }
  const data: Record<string, any> = { ...parsed.data };
  if (data.registrarUrl !== undefined) data.registrarUrl = sanitizeUrl(data.registrarUrl);
  const updated = await db.updateById('domains', String(req.params.id), data);
  res.json({ success: true, data: updated });
});

router.delete('/domains/:id', requirePermission('domains'), async (req: Request, res: Response) => {
  await db.deleteById('domains', String(req.params.id));
  res.json({ success: true });
});

// ======================== HOSTING ========================
const hostingSchema = z.object({
  provider: z.enum(['Render', 'Vercel', 'Netlify', 'Railway', 'DigitalOcean', 'AWS', 'Other']),
  serviceName: z.string().trim().min(2).max(160),
  systemId: z.string().optional().default(''),
  systemName: z.string().optional().default(''),
  dashboardUrl: z.string().optional().default(''),
  deploymentUrl: z.string().optional().default(''),
  serviceType: z.string().optional().default('Web Service'),
  region: z.string().optional().default('eu-west'),
  monthlyCost: z.number().min(0).optional().default(0),
  billingDate: z.string().optional().default(''),
  status: z.enum(['Active', 'Suspended', 'Maintenance', 'Decommissioned']).default('Active'),
  notes: z.string().max(2000).optional().default(''),
});

router.get('/hosting', requirePermission('hosting'), async (_req: Request, res: Response) => {
  const rows = await db.find('hosting_services', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows });
});

router.post('/hosting', requirePermission('hosting'), async (req: Request, res: Response) => {
  const parsed = hostingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Hosting provider and service name are required.' });
    return;
  }
  const created = await db.create('hosting_services', {
    ...parsed.data,
    dashboardUrl: sanitizeUrl(parsed.data.dashboardUrl),
    deploymentUrl: sanitizeUrl(parsed.data.deploymentUrl),
  });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Added Hosting Service',
    module: 'hosting',
    entityId: created._id,
    entityName: `${created.provider}: ${created.serviceName}`,
  });
  res.status(201).json({ success: true, data: created });
});

router.put('/hosting/:id', requirePermission('hosting'), async (req: Request, res: Response) => {
  const parsed = hostingSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid hosting payload' });
    return;
  }
  const data: Record<string, any> = { ...parsed.data };
  if (data.dashboardUrl !== undefined) data.dashboardUrl = sanitizeUrl(data.dashboardUrl);
  if (data.deploymentUrl !== undefined) data.deploymentUrl = sanitizeUrl(data.deploymentUrl);
  const updated = await db.updateById('hosting_services', String(req.params.id), data);
  res.json({ success: true, data: updated });
});

router.delete('/hosting/:id', requirePermission('hosting'), async (req: Request, res: Response) => {
  await db.deleteById('hosting_services', String(req.params.id));
  res.json({ success: true });
});

// ======================== DATABASES ========================
const databaseSchema = z.object({
  databaseName: z.string().trim().min(2).max(160),
  databaseType: z.enum(['MongoDB', 'PostgreSQL', 'MySQL', 'SQLite', 'Other']),
  provider: z.string().trim().max(120).optional().default('MongoDB Atlas'),
  systemId: z.string().optional().default(''),
  systemName: z.string().optional().default(''),
  host: z.string().optional().default(''),
  port: z.string().optional().default(''),
  username: z.string().optional().default(''),
  password: z.string().optional().default(''),
  connectionString: z.string().optional().default(''),
  backupFrequency: z.string().optional().default('Daily'),
  lastBackupDate: z.string().optional().default(''),
  backupLocation: z.string().optional().default(''),
  status: z.enum(['Healthy', 'Backup Due', 'Maintenance', 'Archived']).default('Healthy'),
  notes: z.string().max(2000).optional().default(''),
});

function maskDatabase(doc: Record<string, any>) {
  const clone = { ...doc };
  clone.hasPassword = Boolean(clone.passwordEnc);
  clone.hasConnectionString = Boolean(clone.connectionStringEnc);
  delete clone.passwordEnc;
  delete clone.connectionStringEnc;
  return clone;
}

router.get('/databases', requirePermission('databases'), async (_req: Request, res: Response) => {
  const rows = await db.find('databases', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows.map(maskDatabase) });
});

router.post('/databases', requirePermission('databases'), async (req: Request, res: Response) => {
  const parsed = databaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Database name and type are required.' });
    return;
  }
  const { password, connectionString, ...rest } = parsed.data;
  const created = await db.create('databases', {
    ...rest,
    passwordEnc: password ? encryptSecret(password) : '',
    connectionStringEnc: connectionString ? encryptSecret(connectionString) : '',
  });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Registered Database Inventory',
    module: 'databases',
    entityId: created._id,
    entityName: created.databaseName,
  });
  res.status(201).json({ success: true, data: maskDatabase(created) });
});

router.put('/databases/:id', requirePermission('databases'), async (req: Request, res: Response) => {
  const parsed = databaseSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid database payload' });
    return;
  }
  const { password, connectionString, ...rest } = parsed.data;
  const updates: Record<string, any> = { ...rest };
  if (password) updates.passwordEnc = encryptSecret(password);
  if (connectionString) updates.connectionStringEnc = encryptSecret(connectionString);
  const updated = await db.updateById('databases', String(req.params.id), updates);
  res.json({ success: true, data: updated ? maskDatabase(updated) : null });
});

router.delete('/databases/:id', requirePermission('databases'), async (req: Request, res: Response) => {
  await db.deleteById('databases', String(req.params.id));
  res.json({ success: true });
});

// ======================== TASKS (KANBAN) ========================
const taskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().max(2000).optional().default(''),
  systemId: z.string().optional().default(''),
  systemName: z.string().optional().default(''),
  assignedToId: z.string().optional().default(''),
  assignedToName: z.string().optional().default(''),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).default('Medium'),
  startDate: z.string().optional().default(''),
  deadline: z.string().optional().default(''),
  status: z.enum(['To Do', 'In Progress', 'Review', 'Completed']).default('To Do'),
});

router.get('/tasks', requirePermission('tasks'), async (_req: Request, res: Response) => {
  const rows = await db.find('tasks', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows });
});

router.post('/tasks', requirePermission('tasks'), async (req: Request, res: Response) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Task title is required.' });
    return;
  }
  const created = await db.create('tasks', parsed.data);
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Created Task',
    module: 'tasks',
    entityId: created._id,
    entityName: created.title,
  });
  res.status(201).json({ success: true, data: created });
});

router.put('/tasks/:id', requirePermission('tasks'), async (req: Request, res: Response) => {
  const parsed = taskSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid task update' });
    return;
  }
  const updated = await db.updateById('tasks', String(req.params.id), parsed.data);
  if (updated && parsed.data.status) {
    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: `Moved Task to ${parsed.data.status}`,
      module: 'tasks',
      entityId: updated._id,
      entityName: updated.title,
    });
  }
  res.json({ success: true, data: updated });
});

router.delete('/tasks/:id', requirePermission('tasks'), async (req: Request, res: Response) => {
  await db.deleteById('tasks', String(req.params.id));
  res.json({ success: true });
});

// ======================== HANDOVERS ========================
const handoverSchema = z.object({
  systemId: z.string().min(1),
  systemName: z.string().min(1),
  clientId: z.string().optional().default(''),
  clientName: z.string().min(1),
  handoverDate: z.string().optional().default(''),
  deliveryDate: z.string().optional().default(''),
  websiteUrl: z.string().optional().default(''),
  domainInfo: z.string().optional().default(''),
  hostingInfo: z.string().optional().default(''),
  databaseOwnership: z.string().optional().default(''),
  githubRepo: z.string().optional().default(''),
  documentationRef: z.string().optional().default(''),
  responsibleEmployee: z.string().optional().default(''),
  notes: z.string().max(4000).optional().default(''),
  status: z.enum(['Not Started', 'In Progress', 'Ready for Handover', 'Handed Over', 'Confirmed by Client']).default('Not Started'),
  checklist: z.object({
    websiteTested: z.boolean().default(false),
    adminLoginTested: z.boolean().default(false),
    domainOwnershipConfirmed: z.boolean().default(false),
    hostingAccessTransferred: z.boolean().default(false),
    databaseAccessTransferred: z.boolean().default(false),
    sourceCodeDelivered: z.boolean().default(false),
    documentationDelivered: z.boolean().default(false),
    backupCompleted: z.boolean().default(false),
    clientConfirmationReceived: z.boolean().default(false),
  }).optional(),
});

router.get('/handovers', requirePermission('handovers'), async (_req: Request, res: Response) => {
  const rows = await db.find('handovers', {}, { sort: { updatedAt: -1 } });
  res.json({ success: true, data: rows });
});

router.post('/handovers', requirePermission('handovers'), async (req: Request, res: Response) => {
  const parsed = handoverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'System and client are required for handover record.' });
    return;
  }
  const created = await db.create('handovers', {
    ...parsed.data,
    websiteUrl: sanitizeUrl(parsed.data.websiteUrl),
    githubRepo: sanitizeUrl(parsed.data.githubRepo),
    responsibleEmployee: parsed.data.responsibleEmployee || req.user!.fullName,
    history: [{ date: new Date().toISOString(), actor: req.user!.fullName, action: `Initialized handover (${parsed.data.status})` }],
  });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Created Handover Record',
    module: 'handovers',
    entityId: created._id,
    entityName: created.systemName,
  });
  res.status(201).json({ success: true, data: created });
});

router.put('/handovers/:id', requirePermission('handovers'), async (req: Request, res: Response) => {
  const existing = await db.findById('handovers', String(req.params.id));
  if (!existing) {
    res.status(404).json({ success: false, error: 'Handover record not found' });
    return;
  }
  const parsed = handoverSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Invalid handover update' });
    return;
  }
  const history = Array.isArray(existing.history) ? existing.history : [];
  history.unshift({
    date: new Date().toISOString(),
    actor: req.user!.fullName,
    action: `Updated handover (${parsed.data.status || existing.status})`,
  });
  const updated = await db.updateById('handovers', existing._id, {
    ...parsed.data,
    history: history.slice(0, 30),
  });

  if (parsed.data.status === 'Handed Over' || parsed.data.status === 'Confirmed by Client') {
    await db.updateById('systems', existing.systemId, { status: 'Handed Over' });
  }

  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: `Updated Handover (${parsed.data.status || existing.status})`,
    module: 'handovers',
    entityId: existing._id,
    entityName: existing.systemName,
  });
  res.json({ success: true, data: updated });
});

router.delete('/handovers/:id', requirePermission('handovers'), async (req: Request, res: Response) => {
  await db.deleteById('handovers', String(req.params.id));
  res.json({ success: true });
});

// ======================== PAYMENTS / FINANCE ========================
const paymentSchema = z.object({
  clientId: z.string().min(1),
  clientName: z.string().min(1),
  systemId: z.string().optional().default(''),
  systemName: z.string().optional().default(''),
  projectPrice: z.number().min(0),
  amountPaid: z.number().min(0),
  currency: z.enum(['USD', 'SOS']).default('USD'),
  paymentDate: z.string().min(4),
  paymentMethod: z.enum(['Bank Transfer', 'EVC Plus', 'Zaad', 'Card', 'Cash', 'Other']).default('Bank Transfer'),
  notes: z.string().max(1000).optional().default(''),
});

router.get('/payments', requirePermission('finance'), async (_req: Request, res: Response) => {
  const rows = await db.find('payments', {}, { sort: { paymentDate: -1 } });
  const totalUsdPaid = rows.filter((r) => r.currency === 'USD').reduce((acc, r) => acc + Number(r.amountPaid || 0), 0);
  const totalSosPaid = rows.filter((r) => r.currency === 'SOS').reduce((acc, r) => acc + Number(r.amountPaid || 0), 0);
  const outstandingUsd = rows.filter((r) => r.currency === 'USD').reduce((acc, r) => acc + Number(r.remainingBalance || 0), 0);

  res.json({
    success: true,
    data: {
      payments: rows,
      summary: { totalUsdPaid, totalSosPaid, outstandingUsd },
    },
  });
});

router.post('/payments', requirePermission('finance'), async (req: Request, res: Response) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Client, price, amount paid, and payment date are required.' });
    return;
  }
  const existingCount = await db.count('payments');
  const receiptNumber = `LOOL-RCP-${String(existingCount + 101).padStart(4, '0')}`;
  const remainingBalance = Math.max(0, parsed.data.projectPrice - parsed.data.amountPaid);

  const created = await db.create('payments', {
    ...parsed.data,
    receiptNumber,
    remainingBalance,
  });
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: `Recorded Payment (${receiptNumber})`,
    module: 'finance',
    entityId: created._id,
    entityName: `${parsed.data.clientName} · ${parsed.data.amountPaid} ${parsed.data.currency}`,
  });
  res.status(201).json({ success: true, data: created });
});

router.delete('/payments/:id', requirePermission('finance'), async (req: Request, res: Response) => {
  await db.deleteById('payments', String(req.params.id));
  res.json({ success: true });
});

export default router;
