import { Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db } from '../db/repository.ts';
import { requireAuth, requirePermission, vaultLimiter } from '../middleware/auth.ts';
import { logActivity } from '../services/auditService.ts';
import { decryptSecret, encryptSecret, generateStrongPassword, hashPassword, sanitizeUrl, verifyPassword } from '../utils/crypto.ts';

const router = Router();

router.use(requireAuth, requirePermission('vault'));

function maskCredential(doc: Record<string, any>) {
  return {
    _id: String(doc._id),
    title: doc.title,
    systemId: doc.systemId || '',
    systemName: doc.systemName || '',
    category: doc.category,
    serviceProvider: doc.serviceProvider || '',
    loginUrl: doc.loginUrl || '',
    username: doc.username || '',
    email: doc.email || '',
    hasPassword: Boolean(doc.passwordEnc),
    hasApiKey: Boolean(doc.apiKeyEnc),
    hasSecretKey: Boolean(doc.secretKeyEnc),
    notes: doc.notes || '',
    expirationDate: doc.expirationDate || '',
    ownerName: doc.ownerName || '',
    handoverStatus: doc.handoverStatus || 'Under LOOL Control',
    history: Array.isArray(doc.history) ? doc.history : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function verifyVaultToken(req: Request): boolean {
  const vaultToken = req.get('X-Vault-Token');
  if (!vaultToken) return false;
  try {
    const decoded = jwt.verify(vaultToken, env.jwtSecret) as { sub: string; purpose?: string };
    return decoded.purpose === 'vault' && decoded.sub === req.user!._id;
  } catch {
    return false;
  }
}

router.get('/key-status', async (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      isPersistentKeyConfigured: env.isVaultKeyConfigured,
      algorithm: 'AES-256-GCM',
      keySource: env.isVaultKeyConfigured ? 'Environment Secret (VAULT_ENCRYPTION_KEY)' : 'Ephemeral Preview Key (Set VAULT_ENCRYPTION_KEY for persistent recovery)',
    },
  });
});

router.post('/master-password', vaultLimiter, async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      accountPassword: z.string().min(1),
      masterPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Master password must be at least 8 characters.' });
      return;
    }

    const user = await db.findById('users', req.user!._id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const ok = await verifyPassword(parsed.data.accountPassword, user.passwordHash);
    if (!ok) {
      res.status(401).json({ success: false, error: 'Account login password is incorrect.' });
      return;
    }

    const masterPasswordHash = await hashPassword(parsed.data.masterPassword);
    await db.updateById('users', user._id, { masterPasswordHash });

    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Updated Vault Master Password',
      module: 'vault',
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.json({ success: true, message: 'Vault Master Password saved.' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update Master Password' });
  }
});

router.post('/unlock', vaultLimiter, async (req: Request, res: Response) => {
  try {
    const password = String(req.body?.password || '');
    const user = await db.findById('users', req.user!._id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const targetHash = user.masterPasswordHash || user.passwordHash;
    const valid = await verifyPassword(password, targetHash);
    if (!valid) {
      await logActivity({
        actorId: user._id,
        actorName: user.fullName,
        action: 'Failed Vault Unlock Attempt',
        module: 'vault',
        ipAddress: req.ip || '',
        sensitive: true,
      });
      res.status(401).json({ success: false, error: 'Invalid Master Password.' });
      return;
    }

    const ttlMinutes = user.vaultAutoLockMinutes || 5;
    const vaultToken = jwt.sign(
      { sub: user._id, purpose: 'vault' },
      env.jwtSecret,
      { expiresIn: `${ttlMinutes}m` }
    );

    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Unlocked Password Vault',
      module: 'vault',
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.json({
      success: true,
      data: {
        vaultToken,
        expiresInMinutes: ttlMinutes,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to unlock vault' });
  }
});

router.post('/generate-password', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { password: generateStrongPassword(20) },
  });
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const category = String(req.query.category || '').trim();
    const systemId = String(req.query.systemId || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    const filter: Record<string, any> = {};
    if (category) filter.category = category;
    if (systemId) filter.systemId = systemId;

    const rows = await db.find('credentials', filter, { sort: { updatedAt: -1 } });
    const filtered = search
      ? rows.filter((r) =>
          [r.title, r.serviceProvider, r.username, r.email, r.systemName, r.category]
            .some((v) => String(v || '').toLowerCase().includes(search))
        )
      : rows;

    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: filtered.map(maskCredential) });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load vault credentials' });
  }
});

const credentialSchema = z.object({
  title: z.string().trim().min(2).max(160),
  systemId: z.string().trim().optional().default(''),
  systemName: z.string().trim().optional().default(''),
  category: z.enum([
    'Website Admin', 'Client Admin', 'Hosting Login', 'Domain Registrar',
    'Database Login', 'GitHub', 'Email Accounts', 'API Keys',
    'Environment Variables', 'Server Credentials', 'Other Credentials',
  ]),
  serviceProvider: z.string().trim().max(120).optional().default(''),
  loginUrl: z.string().trim().max(500).optional().default(''),
  username: z.string().trim().max(200).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  password: z.string().max(2000).optional().default(''),
  apiKey: z.string().max(4000).optional().default(''),
  secretKey: z.string().max(4000).optional().default(''),
  notes: z.string().max(4000).optional().default(''),
  expirationDate: z.string().trim().max(40).optional().default(''),
  ownerName: z.string().trim().max(120).optional().default(''),
  handoverStatus: z.enum(['Under LOOL Control', 'Scheduled', 'Transferred']).optional().default('Under LOOL Control'),
});

router.post('/', vaultLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = credentialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid credential payload.' });
      return;
    }

    let resolvedSystemName = parsed.data.systemName;
    if (parsed.data.systemId && !resolvedSystemName) {
      const sys = await db.findById('systems', parsed.data.systemId);
      if (sys) resolvedSystemName = sys.name;
    }

    const created = await db.create('credentials', {
      title: parsed.data.title,
      systemId: parsed.data.systemId,
      systemName: resolvedSystemName,
      category: parsed.data.category,
      serviceProvider: parsed.data.serviceProvider,
      loginUrl: sanitizeUrl(parsed.data.loginUrl),
      username: parsed.data.username,
      email: parsed.data.email,
      passwordEnc: parsed.data.password ? encryptSecret(parsed.data.password) : '',
      apiKeyEnc: parsed.data.apiKey ? encryptSecret(parsed.data.apiKey) : '',
      secretKeyEnc: parsed.data.secretKey ? encryptSecret(parsed.data.secretKey) : '',
      notes: parsed.data.notes,
      expirationDate: parsed.data.expirationDate,
      ownerName: parsed.data.ownerName || req.user!.fullName,
      handoverStatus: parsed.data.handoverStatus,
      history: [{
        changedAt: new Date().toISOString(),
        changedBy: req.user!.fullName,
        summary: 'Credential created and encrypted with AES-256-GCM',
      }],
      createdBy: req.user!._id,
    });

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Created Vault Credential',
      module: 'vault',
      entityId: created._id,
      entityName: created.title,
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.status(201).json({ success: true, data: maskCredential(created) });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to save encrypted credential' });
  }
});

router.post('/:id/reveal', vaultLimiter, async (req: Request, res: Response) => {
  try {
    if (!verifyVaultToken(req)) {
      res.status(403).json({ success: false, error: 'Vault locked. Please verify Master Password to reveal credentials.' });
      return;
    }

    const doc = await db.findById('credentials', String(req.params.id));
    if (!doc) {
      res.status(404).json({ success: false, error: 'Credential not found' });
      return;
    }

    let password = '';
    let apiKey = '';
    let secretKey = '';

    try {
      if (doc.passwordEnc) password = decryptSecret(doc.passwordEnc);
      if (doc.apiKeyEnc) apiKey = decryptSecret(doc.apiKeyEnc);
      if (doc.secretKeyEnc) secretKey = decryptSecret(doc.secretKeyEnc);
    } catch {
      res.status(422).json({
        success: false,
        error: 'Unable to decrypt credential with current VAULT_ENCRYPTION_KEY.',
      });
      return;
    }

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Revealed Vault Secret',
      module: 'vault',
      entityId: doc._id,
      entityName: doc.title,
      details: `Accessed decrypted secret for ${doc.category}`,
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      data: {
        password,
        apiKey,
        secretKey,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to reveal credential' });
  }
});

router.put('/:id', vaultLimiter, async (req: Request, res: Response) => {
  try {
    const existing = await db.findById('credentials', String(req.params.id));
    if (!existing) {
      res.status(404).json({ success: false, error: 'Credential not found' });
      return;
    }

    const parsed = credentialSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid credential update payload.' });
      return;
    }

    const updates: Record<string, any> = {
      ...parsed.data,
    };
    delete updates.password;
    delete updates.apiKey;
    delete updates.secretKey;

    if (parsed.data.loginUrl !== undefined) updates.loginUrl = sanitizeUrl(parsed.data.loginUrl);
    if (parsed.data.password) updates.passwordEnc = encryptSecret(parsed.data.password);
    if (parsed.data.apiKey) updates.apiKeyEnc = encryptSecret(parsed.data.apiKey);
    if (parsed.data.secretKey) updates.secretKeyEnc = encryptSecret(parsed.data.secretKey);

    const history = Array.isArray(existing.history) ? existing.history : [];
    history.unshift({
      changedAt: new Date().toISOString(),
      changedBy: req.user!.fullName,
      summary: parsed.data.password ? 'Rotated encrypted credential secret' : 'Updated credential metadata',
    });
    updates.history = history.slice(0, 25);

    const updated = await db.updateById('credentials', existing._id, updates);

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Updated Vault Credential',
      module: 'vault',
      entityId: existing._id,
      entityName: updated?.title || existing.title,
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.json({ success: true, data: updated ? maskCredential(updated) : null });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update credential' });
  }
});

router.delete('/:id', vaultLimiter, async (req: Request, res: Response) => {
  try {
    const existing = await db.findById('credentials', String(req.params.id));
    if (!existing) {
      res.status(404).json({ success: false, error: 'Credential not found' });
      return;
    }
    await db.deleteById('credentials', existing._id);

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Deleted Vault Credential',
      module: 'vault',
      entityId: existing._id,
      entityName: existing.title,
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to delete credential' });
  }
});

export default router;
