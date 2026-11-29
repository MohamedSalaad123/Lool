import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db, isMongoConnected } from '../db/repository.ts';
import { authLimiter, requireAuth, verifyOriginOrXhr } from '../middleware/auth.ts';
import { logActivity } from '../services/auditService.ts';
import { decryptSecret, encryptSecret, hashPassword, hashToken, verifyPassword } from '../utils/crypto.ts';

const router = Router();

const REFRESH_COOKIE_NAME = 'lool_refresh_token';

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.get('X-Forwarded-Proto') === 'https' || req.protocol === 'https';
}

function setRefreshCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  const https = isHttpsRequest(req);
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    maxAge,
    path: '/',
  });
}

function clearRefreshCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
  });
}

function issueAccessToken(userId: string, role: string): string {
  return jwt.sign({ sub: userId, role, purpose: 'access' }, env.jwtSecret, { expiresIn: '15m' });
}

function issueRefreshToken(userId: string, rememberMe: boolean): string {
  return jwt.sign(
    { sub: userId, jti: crypto.randomBytes(16).toString('hex'), purpose: 'refresh' },
    env.jwtRefreshSecret,
    { expiresIn: rememberMe ? '30d' : '7d' }
  );
}

function sanitizeUser(u: Record<string, any>) {
  return {
    _id: String(u._id),
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    phone: u.phone || '',
    bio: u.bio || '',
    avatarUrl: u.avatarUrl || '',
    twoFactorEnabled: Boolean(u.twoFactorEnabled),
    hasMasterPassword: Boolean(u.masterPasswordHash),
    vaultAutoLockMinutes: u.vaultAutoLockMinutes || 5,
    themePreference: u.themePreference || 'light',
    languagePreference: u.languagePreference || 'en',
    lastLoginAt: u.lastLoginAt || null,
    isActive: Boolean(u.isActive),
  };
}

router.get('/setup-status', async (_req: Request, res: Response) => {
  try {
    const adminCount = await db.count('users', { role: 'Super Admin' });
    res.json({
      success: true,
      data: {
        needsSetup: adminCount === 0,
        databaseMode: isMongoConnected() ? 'mongodb-atlas' : 'local-persistent',
        isPersistent: true,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to check workspace setup status' });
  }
});

const setupSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

router.post('/setup', authLimiter, async (req: Request, res: Response) => {
  try {
    const adminCount = await db.count('users', { role: 'Super Admin' });
    if (adminCount > 0) {
      res.status(409).json({ success: false, error: 'Owner account is already initialized. Please sign in.' });
      return;
    }

    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Please provide a valid name, email, and password (min 8 chars).' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await db.create('users', {
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      passwordHash,
      masterPasswordHash: '',
      role: 'Super Admin',
      permissions: ['all'],
      twoFactorEnabled: false,
      isActive: true,
      themePreference: 'light',
      languagePreference: 'en',
      vaultAutoLockMinutes: 5,
      lastLoginAt: new Date().toISOString(),
    });

    const accessToken = issueAccessToken(created._id, created.role);
    const refreshToken = issueRefreshToken(created._id, true);

    await db.create('sessions', {
      userId: created._id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: req.get('User-Agent') || '',
      ipAddress: req.ip || '',
      rememberMe: true,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    });

    setRefreshCookie(req, res, refreshToken, true);

    await logActivity({
      actorId: created._id,
      actorName: created.fullName,
      action: 'Initialized Super Admin Workspace',
      module: 'auth',
      entityId: created._id,
      entityName: created.email,
      ipAddress: req.ip || '',
    });

    res.status(201).json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(created),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to initialize owner account' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});

router.post('/login', authLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Valid email and password are required.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const user = await db.findOne('users', { email });

    if (!user || !user.isActive) {
      const totalUsers = await db.count('users');
      if (totalUsers === 0) {
        res.status(401).json({
          success: false,
          error: 'No workspace account exists yet. Switch to Create Owner Account to initialize your Super Admin.',
        });
        return;
      }
      res.status(401).json({ success: false, error: 'Invalid email or password.' });
      return;
    }

    if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
      res.status(423).json({
        success: false,
        error: 'Account temporarily locked due to repeated failed attempts. Try again later.',
      });
      return;
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates: Record<string, any> = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= 5) {
        updates.lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      }
      await db.updateById('users', user._id, updates);

      await logActivity({
        actorName: email,
        action: 'Failed Login Attempt',
        module: 'auth',
        ipAddress: req.ip || '',
        sensitive: true,
      });

      res.status(401).json({ success: false, error: 'Invalid email or password.' });
      return;
    }

    if (user.twoFactorEnabled && user.twoFactorSecretEnc) {
      const challengeToken = jwt.sign(
        { sub: user._id, rememberMe: parsed.data.rememberMe, purpose: '2fa' },
        env.jwtSecret,
        { expiresIn: '5m' }
      );
      res.json({
        success: true,
        data: {
          requires2FA: true,
          challengeToken,
        },
      });
      return;
    }

    await db.updateById('users', user._id, {
      failedLoginAttempts: 0,
      lockUntil: null,
      lastLoginAt: new Date().toISOString(),
    });

    const accessToken = issueAccessToken(user._id, user.role);
    const refreshToken = issueRefreshToken(user._id, parsed.data.rememberMe);

    await db.create('sessions', {
      userId: user._id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: req.get('User-Agent') || '',
      ipAddress: req.ip || '',
      rememberMe: parsed.data.rememberMe,
      expiresAt: new Date(Date.now() + (parsed.data.rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    });

    setRefreshCookie(req, res, refreshToken, parsed.data.rememberMe);

    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Signed In',
      module: 'auth',
      entityId: user._id,
      entityName: user.email,
      ipAddress: req.ip || '',
    });

    res.json({
      success: true,
      data: {
        requires2FA: false,
        accessToken,
        user: sanitizeUser(user),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Authentication service error' });
  }
});

router.post('/verify-2fa', authLimiter, async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      challengeToken: z.string().min(10),
      code: z.string().trim().length(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Valid 6-digit verification code is required.' });
      return;
    }

    const decoded = jwt.verify(parsed.data.challengeToken, env.jwtSecret) as {
      sub: string;
      rememberMe?: boolean;
      purpose?: string;
    };

    if (decoded.purpose !== '2fa') {
      res.status(401).json({ success: false, error: 'Invalid 2FA challenge token' });
      return;
    }

    const user = await db.findById('users', decoded.sub);
    if (!user || !user.twoFactorSecretEnc) {
      res.status(401).json({ success: false, error: '2FA configuration not found' });
      return;
    }

    const base32Secret = decryptSecret(user.twoFactorSecretEnc);
    const totp = new OTPAuth.TOTP({
      issuer: 'LOOL TECHNOLOGY CENTER',
      label: user.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });

    const delta = totp.validate({ token: parsed.data.code, window: 1 });
    if (delta === null) {
      res.status(401).json({ success: false, error: 'Invalid verification code' });
      return;
    }

    const rememberMe = Boolean(decoded.rememberMe);
    await db.updateById('users', user._id, {
      failedLoginAttempts: 0,
      lockUntil: null,
      lastLoginAt: new Date().toISOString(),
    });

    const accessToken = issueAccessToken(user._id, user.role);
    const refreshToken = issueRefreshToken(user._id, rememberMe);

    await db.create('sessions', {
      userId: user._id,
      refreshTokenHash: hashToken(refreshToken),
      userAgent: req.get('User-Agent') || '',
      ipAddress: req.ip || '',
      rememberMe,
      expiresAt: new Date(Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    });

    setRefreshCookie(req, res, refreshToken, rememberMe);

    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Signed In with 2FA',
      module: 'auth',
      entityId: user._id,
      entityName: user.email,
      ipAddress: req.ip || '',
    });

    res.json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(user),
      },
    });
  } catch {
    res.status(401).json({ success: false, error: '2FA verification expired or invalid' });
  }
});

router.post('/refresh', verifyOriginOrXhr, async (req: Request, res: Response) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawToken) {
      res.status(401).json({ success: false, error: 'No refresh session found' });
      return;
    }

    const decoded = jwt.verify(rawToken, env.jwtRefreshSecret) as { sub: string; purpose?: string };
    if (decoded.purpose !== 'refresh') {
      clearRefreshCookie(req, res);
      res.status(401).json({ success: false, error: 'Invalid refresh token' });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const session = await db.findOne('sessions', { refreshTokenHash: tokenHash, revoked: false });
    if (!session || new Date(session.expiresAt) < new Date()) {
      clearRefreshCookie(req, res);
      res.status(401).json({ success: false, error: 'Session expired or revoked' });
      return;
    }

    const user = await db.findById('users', decoded.sub);
    if (!user || !user.isActive) {
      clearRefreshCookie(req, res);
      res.status(401).json({ success: false, error: 'Account unavailable' });
      return;
    }

    // Rotate refresh token
    await db.updateById('sessions', session._id, { revoked: true });
    const rememberMe = Boolean(session.rememberMe);
    const nextRefreshToken = issueRefreshToken(user._id, rememberMe);
    await db.create('sessions', {
      userId: user._id,
      refreshTokenHash: hashToken(nextRefreshToken),
      userAgent: req.get('User-Agent') || '',
      ipAddress: req.ip || '',
      rememberMe,
      expiresAt: new Date(Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    });

    setRefreshCookie(req, res, nextRefreshToken, rememberMe);
    const accessToken = issueAccessToken(user._id, user.role);

    res.json({
      success: true,
      data: {
        accessToken,
        user: sanitizeUser(user),
      },
    });
  } catch {
    clearRefreshCookie(req, res);
    res.status(401).json({ success: false, error: 'Invalid refresh session' });
  }
});

router.post('/logout', verifyOriginOrXhr, async (req: Request, res: Response) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawToken) {
      const session = await db.findOne('sessions', { refreshTokenHash: hashToken(rawToken) });
      if (session) {
        await db.updateById('sessions', session._id, { revoked: true });
      }
    }
    clearRefreshCookie(req, res);
    res.json({ success: true, message: 'Signed out cleanly' });
  } catch {
    clearRefreshCookie(req, res);
    res.json({ success: true });
  }
});

router.post('/forgot-password', authLimiter, async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (email) {
    const user = await db.findOne('users', { email });
    if (user) {
      await logActivity({
        actorId: user._id,
        actorName: user.fullName,
        action: 'Requested Password Reset',
        module: 'auth',
        entityName: email,
        details: 'Password reset guidance issued; Super Admin can also issue a reset in User Management.',
        ipAddress: req.ip || '',
        sensitive: true,
      });
    }
  }
  res.json({
    success: true,
    message: 'If an authorized account exists for this email, reset instructions have been logged for your administrator or SMTP dispatcher.',
  });
});

router.post('/reset-password', authLimiter, requireAuth, async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'New password must be at least 8 characters.' });
      return;
    }

    const user = await db.findById('users', req.user!._id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!ok) {
      res.status(401).json({ success: false, error: 'Current password is incorrect.' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db.updateById('users', user._id, { passwordHash });

    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Updated Account Password',
      module: 'auth',
      ipAddress: req.ip || '',
      sensitive: true,
    });

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update password' });
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const user = await db.findById('users', req.user!._id);
  if (!user) {
    res.status(404).json({ success: false, error: 'User not found' });
    return;
  }
  res.json({ success: true, data: sanitizeUser(user) });
});

router.put('/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().max(40).optional(),
      bio: z.string().trim().max(500).optional(),
      themePreference: z.enum(['light', 'dark']).optional(),
      languagePreference: z.enum(['en', 'so']).optional(),
      vaultAutoLockMinutes: z.number().int().min(1).max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid profile values' });
      return;
    }

    const updated = await db.updateById('users', req.user!._id, parsed.data);
    res.json({ success: true, data: updated ? sanitizeUser(updated) : null });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update profile' });
  }
});

router.post('/2fa/setup', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await db.findById('users', req.user!._id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const secret = new OTPAuth.Secret({ size: 20 });
    const totp = new OTPAuth.TOTP({
      issuer: 'LOOL TECHNOLOGY CENTER',
      label: user.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret,
    });

    const otpauthUrl = totp.toString();
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

    // Temporarily store pending encrypted secret until verified
    await db.updateById('users', user._id, {
      twoFactorSecretEnc: encryptSecret(secret.base32),
    });

    res.json({
      success: true,
      data: {
        qrDataUrl,
        manualKey: secret.base32,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to initialize 2FA setup' });
  }
});

router.post('/2fa/enable', requireAuth, async (req: Request, res: Response) => {
  try {
    const code = String(req.body?.code || '').trim();
    const user = await db.findById('users', req.user!._id);
    if (!user || !user.twoFactorSecretEnc) {
      res.status(400).json({ success: false, error: 'Initialize 2FA setup first.' });
      return;
    }

    const base32Secret = decryptSecret(user.twoFactorSecretEnc);
    const totp = new OTPAuth.TOTP({
      issuer: 'LOOL TECHNOLOGY CENTER',
      label: user.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });

    if (totp.validate({ token: code, window: 1 }) === null) {
      res.status(400).json({ success: false, error: 'Invalid 6-digit authenticator code.' });
      return;
    }

    await db.updateById('users', user._id, { twoFactorEnabled: true });
    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Enabled Two-Factor Authentication',
      module: 'auth',
      sensitive: true,
    });

    res.json({ success: true, message: 'Two-Factor Authentication enabled.' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to verify 2FA setup' });
  }
});

router.post('/2fa/disable', requireAuth, async (req: Request, res: Response) => {
  try {
    const password = String(req.body?.password || '');
    const user = await db.findById('users', req.user!._id);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ success: false, error: 'Password confirmation failed.' });
      return;
    }

    await db.updateById('users', user._id, { twoFactorEnabled: false, twoFactorSecretEnc: '' });
    await logActivity({
      actorId: user._id,
      actorName: user.fullName,
      action: 'Disabled Two-Factor Authentication',
      module: 'auth',
      sensitive: true,
    });
    res.json({ success: true, message: 'Two-Factor Authentication disabled.' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to disable 2FA' });
  }
});

router.get('/sessions', requireAuth, async (req: Request, res: Response) => {
  const sessions = await db.find('sessions', { userId: req.user!._id, revoked: false }, { sort: { createdAt: -1 } });
  const sanitized = sessions.map((s) => ({
    _id: s._id,
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    rememberMe: s.rememberMe,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
  }));
  res.json({ success: true, data: sanitized });
});

router.delete('/sessions/:id', requireAuth, async (req: Request, res: Response) => {
  const session = await db.findById('sessions', String(req.params.id));
  if (!session || session.userId !== req.user!._id) {
    res.status(404).json({ success: false, error: 'Session not found' });
    return;
  }
  await db.updateById('sessions', session._id, { revoked: true });
  res.json({ success: true });
});

export default router;
