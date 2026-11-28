import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Request, Response, Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db } from '../db/repository.ts';
import { requireAuth, requirePermission, requireRole } from '../middleware/auth.ts';
import { logActivity } from '../services/auditService.ts';
import { decryptSecret, encryptSecret, hashPassword } from '../utils/crypto.ts';

const router = Router();
router.use(requireAuth);

if (!fs.existsSync(env.fileStorageDir)) {
  fs.mkdirSync(env.fileStorageDir, { recursive: true });
}
if (!fs.existsSync(env.backupStorageDir)) {
  fs.mkdirSync(env.backupStorageDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md', '.json', '.csv', '.sql']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.fileStorageDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error('Unsupported file type. Allowed: PDF, DOCX, XLSX, Images, TXT, MD, JSON, CSV, SQL.'));
    }
    cb(null, true);
  },
});

function resolveSafeFilePath(baseDir: string, storedName: string): string | null {
  if (!storedName || storedName.includes('..') || storedName.includes('/') || storedName.includes('\\')) {
    return null;
  }
  const resolved = path.resolve(baseDir, storedName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

// ======================== DOCUMENTS ========================
router.get('/documents', requirePermission('documents'), async (req: Request, res: Response) => {
  const category = String(req.query.category || '').trim();
  const systemId = String(req.query.systemId || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();

  const filter: Record<string, any> = {};
  if (category) filter.category = category;
  if (systemId) filter.systemId = systemId;

  const rows = await db.find('documents', filter, { sort: { createdAt: -1 } });
  const filtered = search
    ? rows.filter((d) => [d.title, d.fileName, d.category, d.systemName, d.clientName].some((v) => String(v || '').toLowerCase().includes(search)))
    : rows;
  res.json({ success: true, data: filtered });
});

router.post('/documents', requirePermission('documents'), upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Please select a valid file to upload.' });
      return;
    }

    const title = String(req.body?.title || req.file.originalname).trim();
    const category = String(req.body?.category || 'Project Documentation');
    const systemId = String(req.body?.systemId || '');
    const systemName = String(req.body?.systemName || '');
    const clientId = String(req.body?.clientId || '');
    const clientName = String(req.body?.clientName || '');

    let contentPreview = '';
    if (['.txt', '.md', '.json', '.csv', '.sql'].includes(path.extname(req.file.originalname).toLowerCase())) {
      const safePath = resolveSafeFilePath(env.fileStorageDir, req.file.filename);
      if (safePath && fs.existsSync(safePath)) {
        contentPreview = fs.readFileSync(safePath, 'utf8').slice(0, 2000);
      }
    }

    const created = await db.create('documents', {
      title,
      fileName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      category,
      systemId,
      systemName,
      clientId,
      clientName,
      uploadedBy: req.user!.fullName,
      contentPreview,
    });

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Uploaded Document',
      module: 'documents',
      entityId: created._id,
      entityName: created.title,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'File upload failed' });
  }
});

router.get('/documents/:id/download', requirePermission('documents'), async (req: Request, res: Response) => {
  const doc = await db.findById('documents', String(req.params.id));
  if (!doc) {
    res.status(404).json({ success: false, error: 'Document not found' });
    return;
  }
  const safePath = resolveSafeFilePath(env.fileStorageDir, doc.storedName);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ success: false, error: 'Stored file missing on disk' });
    return;
  }
  res.download(safePath, doc.fileName);
});

router.put('/documents/:id', requirePermission('documents'), async (req: Request, res: Response) => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ success: false, error: 'Title is required' });
    return;
  }
  const updated = await db.updateById('documents', String(req.params.id), { title });
  res.json({ success: true, data: updated });
});

router.delete('/documents/:id', requirePermission('documents'), async (req: Request, res: Response) => {
  const doc = await db.findById('documents', String(req.params.id));
  if (doc) {
    const safePath = resolveSafeFilePath(env.fileStorageDir, doc.storedName);
    if (safePath && fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
    }
    await db.deleteById('documents', doc._id);
  }
  res.json({ success: true });
});

// ======================== BACKUP & RESTORE ========================
router.get('/backups', requirePermission('backups'), async (_req: Request, res: Response) => {
  const rows = await db.find('backup_records', {}, { sort: { createdAt: -1 } });
  res.json({ success: true, data: rows });
});

router.post('/backups', requirePermission('backups'), async (req: Request, res: Response) => {
  try {
    const backupType = req.body?.backupType === 'Scheduled' ? 'Scheduled' : 'Manual';
    const snapshot = await db.exportAll();

    const collectionsCount = Object.keys(snapshot).length;
    const recordsCount = Object.values(snapshot).reduce((sum, list) => sum + list.length, 0);

    const jsonPayload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      collections: snapshot,
    });
    const checksumSha256 = crypto.createHash('sha256').update(jsonPayload).digest('hex');
    const encryptedContent = encryptSecret(jsonPayload);

    const fileName = `lool-backup-${Date.now()}.enc.json`;
    const filePath = resolveSafeFilePath(env.backupStorageDir, fileName);
    if (!filePath) {
      res.status(500).json({ success: false, error: 'Invalid backup storage path' });
      return;
    }

    fs.writeFileSync(filePath, encryptedContent, 'utf8');

    // Verify backup before reporting success
    const readBack = fs.readFileSync(filePath, 'utf8');
    const decryptedBack = decryptSecret(readBack);
    const verifiedChecksum = crypto.createHash('sha256').update(decryptedBack).digest('hex');
    const verified = verifiedChecksum === checksumSha256;

    const record = await db.create('backup_records', {
      backupName: fileName,
      backupType,
      storageLocation: `Isolated Backup Storage (${fileName})`,
      encrypted: true,
      verified,
      checksumSha256,
      sizeBytes: Buffer.byteLength(encryptedContent, 'utf8'),
      collectionsCount,
      recordsCount,
      status: verified ? 'Verified' : 'Failed',
      createdBy: req.user!.fullName,
    });

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: verified ? 'Created & Verified Encrypted Backup' : 'Backup Verification Failed',
      module: 'backups',
      entityId: record._id,
      entityName: fileName,
      sensitive: true,
    });

    if (!verified) {
      res.status(500).json({ success: false, error: 'Backup integrity verification failed.' });
      return;
    }

    res.status(201).json({ success: true, data: record });
  } catch {
    res.status(500).json({ success: false, error: 'Backup creation failed' });
  }
});

router.post('/backups/:id/restore', requireRole('Super Admin'), async (req: Request, res: Response) => {
  try {
    const record = await db.findById('backup_records', String(req.params.id));
    if (!record) {
      res.status(404).json({ success: false, error: 'Backup record not found' });
      return;
    }
    const safePath = resolveSafeFilePath(env.backupStorageDir, record.backupName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ success: false, error: 'Backup archive file not found on storage volume' });
      return;
    }

    const encrypted = fs.readFileSync(safePath, 'utf8');
    const decrypted = decryptSecret(encrypted);
    const actualHash = crypto.createHash('sha256').update(decrypted).digest('hex');

    if (actualHash !== record.checksumSha256) {
      res.status(422).json({ success: false, error: 'Backup checksum verification failed. Restore aborted.' });
      return;
    }

    const parsed = JSON.parse(decrypted);
    if (!parsed?.collections) {
      res.status(422).json({ success: false, error: 'Malformed backup structure' });
      return;
    }

    await db.restoreAll(parsed.collections);
    await db.updateById('backup_records', record._id, { status: 'Restored' });

    await logActivity({
      actorId: req.user!._id,
      actorName: req.user!.fullName,
      action: 'Verified & Restored Database Backup',
      module: 'backups',
      entityId: record._id,
      entityName: record.backupName,
      sensitive: true,
    });

    res.json({ success: true, message: 'Backup verified and restored successfully.' });
  } catch {
    res.status(500).json({ success: false, error: 'Backup restore failed' });
  }
});

// ======================== SETTINGS & USER MANAGEMENT ========================
router.get('/settings', async (_req: Request, res: Response) => {
  const settings = await db.findOne('settings', { singletonKey: 'company_settings' });
  res.json({ success: true, data: settings });
});

router.put('/settings', requireRole('Super Admin', 'Admin'), async (req: Request, res: Response) => {
  const existing = await db.findOne('settings', { singletonKey: 'company_settings' });
  if (!existing) {
    res.status(404).json({ success: false, error: 'Settings not initialized' });
    return;
  }
  const allowed = {
    companyName: req.body?.companyName,
    sloganEn: req.body?.sloganEn,
    sloganSo: req.body?.sloganSo,
    companyEmail: req.body?.companyEmail,
    companyPhone: req.body?.companyPhone,
    whatsapp: req.body?.whatsapp,
    address: req.body?.address,
    website: req.body?.website,
    defaultCurrency: req.body?.defaultCurrency,
    timeZone: req.body?.timeZone,
    dateFormat: req.body?.dateFormat,
    notificationPrefs: req.body?.notificationPrefs,
  };
  const cleaned = Object.fromEntries(Object.entries(allowed).filter(([, v]) => v !== undefined));
  const updated = await db.updateById('settings', existing._id, cleaned);

  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Updated Company Settings',
    module: 'settings',
  });
  res.json({ success: true, data: updated });
});

router.get('/users', requireRole('Super Admin', 'Admin'), async (_req: Request, res: Response) => {
  const users = await db.find('users', {}, { sort: { createdAt: -1 } });
  const sanitized = users.map((u) => ({
    _id: u._id,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    permissions: u.permissions || [],
    phone: u.phone || '',
    twoFactorEnabled: Boolean(u.twoFactorEnabled),
    isActive: Boolean(u.isActive),
    lastLoginAt: u.lastLoginAt || null,
    createdAt: u.createdAt,
  }));
  res.json({ success: true, data: sanitized });
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  role: z.enum(['Super Admin', 'Admin', 'Employee']),
  permissions: z.array(z.string()).default([]),
  phone: z.string().optional().default(''),
});

router.post('/users', requireRole('Super Admin'), async (req: Request, res: Response) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'Valid name, email, role, and password (min 8 chars) required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await db.findOne('users', { email });
  if (existing) {
    res.status(409).json({ success: false, error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const created = await db.create('users', {
    fullName: parsed.data.fullName,
    email,
    passwordHash,
    role: parsed.data.role,
    permissions: parsed.data.role === 'Super Admin' ? ['all'] : parsed.data.permissions,
    phone: parsed.data.phone,
    isActive: true,
    twoFactorEnabled: false,
    themePreference: 'light',
    languagePreference: 'en',
  });

  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: `Added User (${created.role})`,
    module: 'users',
    entityId: created._id,
    entityName: created.email,
    sensitive: true,
  });

  res.status(201).json({
    success: true,
    data: {
      _id: created._id,
      fullName: created.fullName,
      email: created.email,
      role: created.role,
      permissions: created.permissions,
      isActive: created.isActive,
    },
  });
});

router.put('/users/:id', requireRole('Super Admin'), async (req: Request, res: Response) => {
  const targetId = String(req.params.id);
  const updates: Record<string, any> = {};
  if (req.body?.fullName) updates.fullName = String(req.body.fullName).trim();
  if (req.body?.role && ['Super Admin', 'Admin', 'Employee'].includes(req.body.role)) updates.role = req.body.role;
  if (Array.isArray(req.body?.permissions)) updates.permissions = req.body.permissions;
  if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
  if (req.body?.newPassword && String(req.body.newPassword).length >= 8) {
    updates.passwordHash = await hashPassword(String(req.body.newPassword));
  }

  const updated = await db.updateById('users', targetId, updates);
  await logActivity({
    actorId: req.user!._id,
    actorName: req.user!.fullName,
    action: 'Updated User Role & Permissions',
    module: 'users',
    entityId: targetId,
    sensitive: true,
  });
  res.json({ success: true, data: updated ? { _id: updated._id, fullName: updated.fullName, email: updated.email, role: updated.role, permissions: updated.permissions, isActive: updated.isActive } : null });
});

router.delete('/users/:id', requireRole('Super Admin'), async (req: Request, res: Response) => {
  const targetId = String(req.params.id);
  if (targetId === req.user!._id) {
    res.status(400).json({ success: false, error: 'You cannot delete your own Super Admin account.' });
    return;
  }
  await db.deleteById('users', targetId);
  res.json({ success: true });
});

export default router;
