import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { db } from '../db/repository.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { logActivity } from '../services/auditService.ts';
import { encryptSecret, sanitizeUrl } from '../utils/crypto.ts';

const router = Router();
router.use(requireAuth, requirePermission('systems'));

function sanitizeSystemForResponse(sys: Record<string, any>) {
  const clone = { ...sys };
  if (clone.databaseSummary) {
    clone.databaseSummary = {
      ...clone.databaseSummary,
      hasPassword: Boolean(clone.databaseSummary.passwordEnc),
      hasConnectionString: Boolean(clone.databaseSummary.connectionEnc),
    };
    delete clone.databaseSummary.passwordEnc;
    delete clone.databaseSummary.connectionEnc;
  }
  return clone;
}

const systemSchema = z.object({
  projectCode: z.string().trim().min(2).max(50).optional(),
  name: z.string().trim().min(2).max(160),
  logoUrl: z.string().trim().max(500).optional().default(''),
  screenshotUrl: z.string().trim().max(500).optional().default(''),
  description: z.string().max(4000).optional().default(''),
  summarySo: z.string().max(4000).optional().default(''),
  category: z.string().trim().min(2).max(120),
  clientId: z.string().trim().optional().default(''),
  clientName: z.string().trim().max(160).optional().default(''),
  clientPhone: z.string().trim().max(60).optional().default(''),
  clientEmail: z.string().trim().max(160).optional().default(''),
  startDate: z.string().trim().max(40).optional().default(''),
  expectedCompletionDate: z.string().trim().max(40).optional().default(''),
  actualCompletionDate: z.string().trim().max(40).optional().default(''),
  status: z.enum(['Planning', 'Development', 'Testing', 'Ready for Delivery', 'Live', 'Handed Over', 'Maintenance', 'Archived']).default('Planning'),
  isPublic: z.boolean().optional().default(false),
  projectValue: z.number().min(0).optional().default(0),
  currency: z.enum(['USD', 'SOS']).optional().default('USD'),
  website: z.object({
    websiteUrl: z.string().optional().default(''),
    domainName: z.string().optional().default(''),
    frontendUrl: z.string().optional().default(''),
    backendUrl: z.string().optional().default(''),
    apiBaseUrl: z.string().optional().default(''),
    sslStatus: z.string().optional().default('Active'),
    websiteStatus: z.string().optional().default('Online'),
    deploymentDate: z.string().optional().default(''),
  }).optional(),
  development: z.object({
    programmingLanguage: z.string().optional().default('TypeScript'),
    frontendFramework: z.string().optional().default('React'),
    backendFramework: z.string().optional().default('Node.js / Express'),
    databaseTechnology: z.string().optional().default('MongoDB'),
    githubRepoUrl: z.string().optional().default(''),
    githubBranch: z.string().optional().default('main'),
    version: z.string().optional().default('1.0.0'),
    developerNotes: z.string().optional().default(''),
    technologies: z.array(z.string()).optional().default([]),
  }).optional(),
  hostingSummary: z.object({
    provider: z.string().optional().default(''),
    serviceName: z.string().optional().default(''),
    dashboardUrl: z.string().optional().default(''),
    deploymentUrl: z.string().optional().default(''),
    region: z.string().optional().default(''),
    cost: z.number().optional().default(0),
    billingDate: z.string().optional().default(''),
    status: z.string().optional().default('Active'),
  }).optional(),
  databaseSummary: z.object({
    name: z.string().optional().default(''),
    provider: z.string().optional().default(''),
    type: z.string().optional().default('MongoDB'),
    host: z.string().optional().default(''),
    username: z.string().optional().default(''),
    password: z.string().optional().default(''),
    connectionString: z.string().optional().default(''),
    backupFrequency: z.string().optional().default('Daily'),
    lastBackupDate: z.string().optional().default(''),
    notes: z.string().optional().default(''),
  }).optional(),
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const status = String(req.query.status || '').trim();
    const category = String(req.query.category || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    const filter: Record<string, any> = {};
    if (status) filter.status = status;
    if (category) filter.category = category;

    const rows = await db.find('systems', filter, { sort: { createdAt: -1 } });
    const filtered = search
      ? rows.filter((s) =>
          [s.name, s.projectCode, s.clientName, s.category, s.website?.domainName]
            .some((v) => String(v || '').toLowerCase().includes(qTrim(search)))
        )
      : rows;

    res.json({ success: true, data: filtered.map(sanitizeSystemForResponse) });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load systems' });
  }
});

function qTrim(s: string) {
  return s.trim().toLowerCase();
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const parsed = systemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid system details provided.' });
      return;
    }

    const existingCount = await db.count('systems');
    const projectCode = parsed.data.projectCode || `LOOL-SYS-${String(existingCount + 1).padStart(3, '0')}`;

    const dbSummary = parsed.data.databaseSummary;
    const payload: Record<string, any> = {
      ...parsed.data,
      projectCode,
      website: parsed.data.website ? {
        ...parsed.data.website,
        websiteUrl: sanitizeUrl(parsed.data.website.websiteUrl),
        frontendUrl: sanitizeUrl(parsed.data.website.frontendUrl),
        backendUrl: sanitizeUrl(parsed.data.website.backendUrl),
        apiBaseUrl: sanitizeUrl(parsed.data.website.apiBaseUrl),
      } : undefined,
      development: parsed.data.development ? {
        ...parsed.data.development,
        githubRepoUrl: sanitizeUrl(parsed.data.development.githubRepoUrl),
      } : undefined,
      databaseSummary: dbSummary ? {
        name: dbSummary.name,
        provider: dbSummary.provider,
        type: dbSummary.type,
        host: dbSummary.host,
        username: dbSummary.username,
        passwordEnc: dbSummary.password ? encryptSecret(dbSummary.password) : '',
        connectionEnc: dbSummary.connectionString ? encryptSecret(dbSummary.connectionString) : '',
        backupFrequency: dbSummary.backupFrequency,
        lastBackupDate: dbSummary.lastBackupDate,
        notes: dbSummary.notes,
      } : undefined,
      createdBy: req.user!._id,
    };

    const created = await db.create('systems', payload);
    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Created System',
      module: 'systems',
      entityId: created._id,
      entityName: created.name,
      ipAddress: req.ip || '',
    });

    res.status(201).json({ success: true, data: sanitizeSystemForResponse(created) });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create system' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const sys = await db.findById('systems', id);
    if (!sys) {
      res.status(404).json({ success: false, error: 'System not found' });
      return;
    }

    const [domains, hosting, databases, credentials, documents, tasks, handovers, activities, client] = await Promise.all([
      db.find('domains', { systemId: id }),
      db.find('hosting_services', { systemId: id }),
      db.find('databases', { systemId: id }),
      db.find('credentials', { systemId: id }),
      db.find('documents', { systemId: id }),
      db.find('tasks', { systemId: id }),
      db.find('handovers', { systemId: id }),
      db.find('activities', { entityId: id }, { sort: { createdAt: -1 }, limit: 30 }),
      sys.clientId ? db.findById('clients', sys.clientId) : Promise.resolve(null),
    ]);

    res.json({
      success: true,
      data: {
        system: sanitizeSystemForResponse(sys),
        domains,
        hosting,
        databases: databases.map((d) => ({ ...d, passwordEnc: undefined, connectionStringEnc: undefined, hasPassword: Boolean(d.passwordEnc) })),
        credentials: credentials.map((c) => ({
          _id: c._id,
          title: c.title,
          category: c.category,
          serviceProvider: c.serviceProvider,
          username: c.username,
          handoverStatus: c.handoverStatus,
          expirationDate: c.expirationDate,
        })),
        documents,
        tasks,
        handovers,
        activities,
        client,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load system details' });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await db.findById('systems', id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'System not found' });
      return;
    }

    const parsed = systemSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid system update payload.' });
      return;
    }

    const updates: Record<string, any> = { ...parsed.data };
    if (parsed.data.databaseSummary) {
      const ds = parsed.data.databaseSummary;
      updates.databaseSummary = {
        ...(existing.databaseSummary || {}),
        name: ds.name ?? existing.databaseSummary?.name ?? '',
        provider: ds.provider ?? existing.databaseSummary?.provider ?? '',
        type: ds.type ?? existing.databaseSummary?.type ?? 'MongoDB',
        host: ds.host ?? existing.databaseSummary?.host ?? '',
        username: ds.username ?? existing.databaseSummary?.username ?? '',
        backupFrequency: ds.backupFrequency ?? existing.databaseSummary?.backupFrequency ?? 'Daily',
        lastBackupDate: ds.lastBackupDate ?? existing.databaseSummary?.lastBackupDate ?? '',
        notes: ds.notes ?? existing.databaseSummary?.notes ?? '',
        passwordEnc: ds.password ? encryptSecret(ds.password) : (existing.databaseSummary?.passwordEnc || ''),
        connectionEnc: ds.connectionString ? encryptSecret(ds.connectionString) : (existing.databaseSummary?.connectionEnc || ''),
      };
    }

    const updated = await db.updateById('systems', id, updates);
    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: `Updated System (${updated?.status || existing.status})`,
      module: 'systems',
      entityId: id,
      entityName: updated?.name || existing.name,
      ipAddress: req.ip || '',
    });

    res.json({ success: true, data: updated ? sanitizeSystemForResponse(updated) : null });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update system' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await db.findById('systems', id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'System not found' });
      return;
    }
    await db.deleteById('systems', id);
    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Deleted System',
      module: 'systems',
      entityId: id,
      entityName: existing.name,
      ipAddress: req.ip || '',
    });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to delete system' });
  }
});

router.get('/:id/export', async (req: Request, res: Response) => {
  const sys = await db.findById('systems', String(req.params.id));
  if (!sys) {
    res.status(404).json({ success: false, error: 'System not found' });
    return;
  }
  // Safe export: strip encrypted fields so plaintext secrets never appear in exported files
  const safeExport = sanitizeSystemForResponse(sys);
  res.setHeader('Content-Disposition', `attachment; filename="${sys.projectCode || 'system'}-export.json"`);
  res.json(safeExport);
});

export default router;
