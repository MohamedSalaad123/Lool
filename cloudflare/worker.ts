import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { z } from 'zod';
import {
  base64ToBytes,
  bytesToBase64,
  decryptSecret,
  encryptSecret,
  generateStrongPassword,
  hashPassword,
  isVaultKeyConfigured,
  randomHex,
  sanitizeUrl,
  sha256Hex,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './edgeCrypto.ts';
import { EdgeDatabase, ensureEdgeSeeded } from './edgeDb.ts';
import type { EdgeEnv, EdgeExecutionContext } from './edgeTypes.ts';

const REFRESH_COOKIE_NAME = 'lool_refresh_token';
let ephemeralFallback: {
  jwtSecret: string;
  jwtRefreshSecret: string;
  vaultFallbackSeed: string;
} | null = null;

interface EdgeAuthUser {
  _id: string;
  fullName: string;
  email: string;
  role: 'Super Admin' | 'Admin' | 'Employee';
  permissions: string[];
}

function getSecrets(env: EdgeEnv) {
  if (!ephemeralFallback) {
    ephemeralFallback = {
      jwtSecret: randomHex(32),
      jwtRefreshSecret: randomHex(32),
      vaultFallbackSeed: randomHex(32),
    };
  }
  return {
    jwtSecret: (env.JWT_SECRET || '').trim() || ephemeralFallback.jwtSecret,
    jwtRefreshSecret: (env.JWT_REFRESH_SECRET || '').trim() || ephemeralFallback.jwtRefreshSecret,
    vaultRawKey: (env.VAULT_ENCRYPTION_KEY || '').trim(),
    vaultFallbackSeed: ephemeralFallback.vaultFallbackSeed,
  };
}

function isAllowedOrigin(origin: string | null, env: EdgeEnv): boolean {
  if (!origin) return false;
  if (env.FRONTEND_URL && origin === env.FRONTEND_URL.trim()) return true;
  if (env.APP_URL && origin === env.APP_URL.trim()) return true;
  if (
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.endsWith('.workers.dev') ||
    origin.endsWith('.pages.dev') ||
    origin.endsWith('.run.app') ||
    origin.endsWith('.vercel.app')
  ) {
    return true;
  }
  return false;
}

function buildCorsHeaders(request: Request, env: EdgeEnv): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  if (origin && isAllowedOrigin(origin, env)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Vault-Token');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return headers;
}

function jsonResponse(
  request: Request,
  env: EdgeEnv,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
  cookies?: string[]
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  if (cookies) {
    for (const c of cookies) {
      headers.append('Set-Cookie', c);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('X-Forwarded-Proto');
  if (proto) return proto === 'https';
  return request.url.startsWith('https://');
}

function buildRefreshCookie(request: Request, token: string, rememberMe: boolean): string {
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 : 7 * 24 * 60 * 60;
  const https = isHttpsRequest(request);
  if (https) {
    return `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}; Path=/`;
  }
  return `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; Path=/`;
}

function buildClearRefreshCookie(request: Request): string {
  const https = isHttpsRequest(request);
  if (https) {
    return `${REFRESH_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0; Path=/`;
  }
  return `${REFRESH_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Max-Age=0; Path=/`;
}

async function readJsonBody<T = Record<string, any>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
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

function sanitizeSystem(sys: Record<string, any>) {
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

function maskDatabase(doc: Record<string, any>) {
  const clone = { ...doc };
  clone.hasPassword = Boolean(clone.passwordEnc);
  clone.hasConnectionString = Boolean(clone.connectionStringEnc);
  delete clone.passwordEnc;
  delete clone.connectionStringEnc;
  return clone;
}

function verifyOriginOrXhr(request: Request, env: EdgeEnv): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  if (request.headers.get('X-Requested-With') === 'XMLHttpRequest') return true;
  const origin = request.headers.get('Origin');
  const host = request.headers.get('X-Forwarded-Host') || request.headers.get('Host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
      if (env.FRONTEND_URL && new URL(env.FRONTEND_URL).host === originHost) return true;
    } catch {
      return false;
    }
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  return !origin && !cookies[REFRESH_COOKIE_NAME];
}

async function authenticateRequest(request: Request, db: EdgeDatabase, env: EdgeEnv): Promise<EdgeAuthUser | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const { jwtSecret } = getSecrets(env);

  try {
    const payload = await verifyJwt<{ sub: string; purpose?: string }>(token, jwtSecret);
    if (payload.purpose && payload.purpose !== 'access') return null;
    const user = await db.findById('users', payload.sub);
    if (!user || !user.isActive) return null;
    return {
      _id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
    };
  } catch {
    return null;
  }
}

function hasPermission(user: EdgeAuthUser, moduleKey: string): boolean {
  return user.role === 'Super Admin' || user.permissions.includes('all') || user.permissions.includes(moduleKey);
}

async function logActivity(
  db: EdgeDatabase,
  input: {
    actorId?: string;
    actorName?: string;
    action: string;
    module: string;
    entityId?: string;
    entityName?: string;
    details?: string;
    ipAddress?: string;
    sensitive?: boolean;
  }
) {
  try {
    await db.create('activities', {
      actorId: input.actorId || '',
      actorName: input.actorName || 'System',
      action: input.action,
      module: input.module,
      entityId: input.entityId || '',
      entityName: input.entityName || '',
      details: input.details || '',
      ipAddress: input.ipAddress || '',
      sensitive: Boolean(input.sensitive),
    });
  } catch {
    // non-fatal
  }
}

function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '';
}

export async function handleApiRequest(request: Request, env: EdgeEnv): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const db = new EdgeDatabase(env);
  await ensureEdgeSeeded(db, env);

  const secrets = getSecrets(env);
  const ip = getClientIp(request);

  // ---------------- PUBLIC ROUTES ----------------
  if (path === '/api/health' && method === 'GET') {
    const isBun = typeof (globalThis as any).Bun !== 'undefined';
    return jsonResponse(request, env, {
      success: true,
      status: 'healthy',
      service: 'LOOL TECHNOLOGY CENTER API',
      runtime: isBun ? 'bun-edge' : 'cloudflare-workers',
      databaseMode: db.mode,
      timestamp: new Date().toISOString(),
    });
  }

  if (path === '/api/public/portfolio' && method === 'GET') {
    const publicSystems = await db.find('systems', { isPublic: true }, { sort: { createdAt: -1 } });
    const sanitized = publicSystems
      .filter((s) => s.status !== 'Archived')
      .map((s) => ({
        _id: s._id,
        projectCode: s.projectCode,
        name: s.name,
        logoUrl: s.logoUrl || '',
        screenshotUrl: s.screenshotUrl || '',
        description: s.description || '',
        summarySo: s.summarySo || '',
        category: s.category,
        completionDate: s.actualCompletionDate || s.expectedCompletionDate || '',
        status: s.status,
        websiteUrl: s.website?.websiteUrl || '',
        technologies: Array.isArray(s.development?.technologies) ? s.development.technologies : [],
      }));
    return jsonResponse(request, env, { success: true, data: sanitized });
  }

  if (path === '/api/public/stats' && method === 'GET') {
    const [systems, clients] = await Promise.all([db.find('systems'), db.find('clients')]);
    const activeOrLive = systems.filter((s) => ['Live', 'Handed Over', 'Maintenance'].includes(s.status)).length;
    const publicCount = systems.filter((s) => s.isPublic).length;
    return jsonResponse(request, env, {
      success: true,
      data: {
        totalSystems: systems.length,
        liveSystems: activeOrLive,
        publicShowcaseCount: publicCount,
        clientOrganizations: Math.max(clients.length, publicCount),
      },
    });
  }

  if (path === '/api/public/contact' && method === 'POST') {
    const body = await readJsonBody(request);
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      phone: z.string().trim().max(40).optional().default(''),
      subject: z.string().trim().min(3).max(200),
      message: z.string().trim().min(10).max(4000),
      websiteHoneypot: z.string().optional().default(''),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(request, env, { success: false, error: 'Please complete all required contact fields accurately.' }, 400);
    }
    if (parsed.data.websiteHoneypot.trim().length > 0) {
      return jsonResponse(request, env, { success: true, message: 'Message received.' }, 201);
    }
    const saved = await db.create('contact_messages', {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: 'New',
    });
    await db.create('notifications', {
      type: 'Client Message',
      title: `New inquiry: ${parsed.data.subject}`,
      message: `${parsed.data.name} (${parsed.data.email}) sent a message.`,
      severity: 'info',
      relatedLink: '/admin/notifications',
      isRead: false,
    });
    return jsonResponse(request, env, { success: true, data: { _id: saved._id }, message: 'Message submitted successfully.' }, 201);
  }

  // ---------------- AUTH ROUTES ----------------
  if (path === '/api/auth/setup-status' && method === 'GET') {
    const adminCount = await db.count('users', { role: 'Super Admin' });
    return jsonResponse(request, env, {
      success: true,
      data: {
        needsSetup: adminCount === 0,
        databaseMode: db.mode,
        isPersistent: db.mode !== 'edge-memory',
      },
    });
  }

  if (path === '/api/auth/setup' && method === 'POST') {
    const adminCount = await db.count('users', { role: 'Super Admin' });
    if (adminCount > 0) {
      return jsonResponse(request, env, { success: false, error: 'Owner account is already initialized. Please sign in.' }, 409);
    }
    const body = await readJsonBody(request);
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(100),
        email: z.string().trim().email().max(160),
        password: z.string().min(8).max(128),
      })
      .safeParse(body);
    if (!parsed.success) {
      return jsonResponse(request, env, { success: false, error: 'Please provide a valid name, email, and password (min 8 chars).' }, 400);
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

    const accessToken = await signJwt({ sub: created._id, role: created.role, purpose: 'access' }, secrets.jwtSecret, 900);
    const refreshToken = await signJwt(
      { sub: created._id, jti: randomHex(16), purpose: 'refresh' },
      secrets.jwtRefreshSecret,
      30 * 24 * 3600
    );

    await db.create('sessions', {
      userId: created._id,
      refreshTokenHash: await sha256Hex(refreshToken),
      userAgent: request.headers.get('User-Agent') || '',
      ipAddress: ip,
      rememberMe: true,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    });

    await logActivity(db, {
      actorId: created._id,
      actorName: created.fullName,
      action: 'Initialized Super Admin Workspace',
      module: 'auth',
      entityId: created._id,
      entityName: created.email,
      ipAddress: ip,
    });

    return jsonResponse(
      request,
      env,
      { success: true, data: { accessToken, user: sanitizeUser(created) } },
      201,
      undefined,
      [buildRefreshCookie(request, refreshToken, true)]
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(request);
    const parsed = z
      .object({
        email: z.string().trim().email(),
        password: z.string().min(1),
        rememberMe: z.boolean().optional().default(false),
      })
      .safeParse(body);

    if (!parsed.success) {
      return jsonResponse(request, env, { success: false, error: 'Valid email and password are required.' }, 400);
    }

    const email = parsed.data.email.toLowerCase();
    const user = await db.findOne('users', { email });
    if (!user || !user.isActive) {
      const totalUsers = await db.count('users');
      if (totalUsers === 0) {
        return jsonResponse(
          request,
          env,
          {
            success: false,
            error: 'No workspace account exists yet. Switch to Create Owner Account to initialize your Super Admin.',
          },
          401
        );
      }
      return jsonResponse(request, env, { success: false, error: 'Invalid email or password.' }, 401);
    }
    if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
      return jsonResponse(request, env, { success: false, error: 'Account temporarily locked. Try again later.' }, 423);
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates: Record<string, any> = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= 5) {
        updates.lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      }
      await db.updateById('users', user._id, updates);
      await logActivity(db, { actorName: email, action: 'Failed Login Attempt', module: 'auth', ipAddress: ip, sensitive: true });
      return jsonResponse(request, env, { success: false, error: 'Invalid email or password.' }, 401);
    }

    if (user.twoFactorEnabled && user.twoFactorSecretEnc) {
      const challengeToken = await signJwt(
        { sub: user._id, rememberMe: parsed.data.rememberMe, purpose: '2fa' },
        secrets.jwtSecret,
        300
      );
      return jsonResponse(request, env, { success: true, data: { requires2FA: true, challengeToken } });
    }

    await db.updateById('users', user._id, {
      failedLoginAttempts: 0,
      lockUntil: null,
      lastLoginAt: new Date().toISOString(),
    });

    const ttlSeconds = (parsed.data.rememberMe ? 30 : 7) * 24 * 3600;
    const accessToken = await signJwt({ sub: user._id, role: user.role, purpose: 'access' }, secrets.jwtSecret, 900);
    const refreshToken = await signJwt({ sub: user._id, jti: randomHex(16), purpose: 'refresh' }, secrets.jwtRefreshSecret, ttlSeconds);

    await db.create('sessions', {
      userId: user._id,
      refreshTokenHash: await sha256Hex(refreshToken),
      userAgent: request.headers.get('User-Agent') || '',
      ipAddress: ip,
      rememberMe: parsed.data.rememberMe,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      revoked: false,
    });

    await logActivity(db, {
      actorId: user._id,
      actorName: user.fullName,
      action: 'Signed In',
      module: 'auth',
      entityId: user._id,
      entityName: user.email,
      ipAddress: ip,
    });

    return jsonResponse(
      request,
      env,
      { success: true, data: { requires2FA: false, accessToken, user: sanitizeUser(user) } },
      200,
      undefined,
      [buildRefreshCookie(request, refreshToken, parsed.data.rememberMe)]
    );
  }

  if (path === '/api/auth/verify-2fa' && method === 'POST') {
    const body = await readJsonBody(request);
    const parsed = z.object({ challengeToken: z.string().min(10), code: z.string().trim().length(6) }).safeParse(body);
    if (!parsed.success) {
      return jsonResponse(request, env, { success: false, error: 'Valid 6-digit verification code is required.' }, 400);
    }

    try {
      const decoded = await verifyJwt<{ sub: string; rememberMe?: boolean; purpose?: string }>(
        parsed.data.challengeToken,
        secrets.jwtSecret
      );
      if (decoded.purpose !== '2fa') {
        return jsonResponse(request, env, { success: false, error: 'Invalid 2FA challenge token' }, 401);
      }
      const user = await db.findById('users', decoded.sub);
      if (!user || !user.twoFactorSecretEnc) {
        return jsonResponse(request, env, { success: false, error: '2FA configuration not found' }, 401);
      }
      const base32Secret = await decryptSecret(user.twoFactorSecretEnc, secrets.vaultRawKey, secrets.vaultFallbackSeed);
      const totp = new OTPAuth.TOTP({
        issuer: 'LOOL TECHNOLOGY CENTER',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(base32Secret),
      });
      if (totp.validate({ token: parsed.data.code, window: 1 }) === null) {
        return jsonResponse(request, env, { success: false, error: 'Invalid verification code' }, 401);
      }

      const rememberMe = Boolean(decoded.rememberMe);
      const ttlSeconds = (rememberMe ? 30 : 7) * 24 * 3600;
      await db.updateById('users', user._id, { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date().toISOString() });
      const accessToken = await signJwt({ sub: user._id, role: user.role, purpose: 'access' }, secrets.jwtSecret, 900);
      const refreshToken = await signJwt({ sub: user._id, jti: randomHex(16), purpose: 'refresh' }, secrets.jwtRefreshSecret, ttlSeconds);

      await db.create('sessions', {
        userId: user._id,
        refreshTokenHash: await sha256Hex(refreshToken),
        userAgent: request.headers.get('User-Agent') || '',
        ipAddress: ip,
        rememberMe,
        expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        revoked: false,
      });

      return jsonResponse(
        request,
        env,
        { success: true, data: { accessToken, user: sanitizeUser(user) } },
        200,
        undefined,
        [buildRefreshCookie(request, refreshToken, rememberMe)]
      );
    } catch {
      return jsonResponse(request, env, { success: false, error: '2FA verification expired or invalid' }, 401);
    }
  }

  if (path === '/api/auth/refresh' && method === 'POST') {
    if (!verifyOriginOrXhr(request, env)) {
      return jsonResponse(request, env, { success: false, error: 'CSRF verification failed' }, 403);
    }
    const cookies = parseCookies(request.headers.get('Cookie'));
    const rawToken = cookies[REFRESH_COOKIE_NAME];
    if (!rawToken) {
      return jsonResponse(request, env, { success: false, error: 'No refresh session found' }, 401);
    }
    try {
      const decoded = await verifyJwt<{ sub: string; purpose?: string }>(rawToken, secrets.jwtRefreshSecret);
      if (decoded.purpose !== 'refresh') {
        return jsonResponse(request, env, { success: false, error: 'Invalid refresh token' }, 401, undefined, [buildClearRefreshCookie(request)]);
      }
      const tokenHash = await sha256Hex(rawToken);
      const session = await db.findOne('sessions', { refreshTokenHash: tokenHash, revoked: false });
      if (!session || new Date(session.expiresAt) < new Date()) {
        return jsonResponse(request, env, { success: false, error: 'Session expired or revoked' }, 401, undefined, [buildClearRefreshCookie(request)]);
      }
      const user = await db.findById('users', decoded.sub);
      if (!user || !user.isActive) {
        return jsonResponse(request, env, { success: false, error: 'Account unavailable' }, 401, undefined, [buildClearRefreshCookie(request)]);
      }

      await db.updateById('sessions', session._id, { revoked: true });
      const rememberMe = Boolean(session.rememberMe);
      const ttlSeconds = (rememberMe ? 30 : 7) * 24 * 3600;
      const nextRefresh = await signJwt({ sub: user._id, jti: randomHex(16), purpose: 'refresh' }, secrets.jwtRefreshSecret, ttlSeconds);
      await db.create('sessions', {
        userId: user._id,
        refreshTokenHash: await sha256Hex(nextRefresh),
        userAgent: request.headers.get('User-Agent') || '',
        ipAddress: ip,
        rememberMe,
        expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        revoked: false,
      });

      const accessToken = await signJwt({ sub: user._id, role: user.role, purpose: 'access' }, secrets.jwtSecret, 900);
      return jsonResponse(
        request,
        env,
        { success: true, data: { accessToken, user: sanitizeUser(user) } },
        200,
        undefined,
        [buildRefreshCookie(request, nextRefresh, rememberMe)]
      );
    } catch {
      return jsonResponse(request, env, { success: false, error: 'Invalid refresh session' }, 401, undefined, [buildClearRefreshCookie(request)]);
    }
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(request.headers.get('Cookie'));
    const rawToken = cookies[REFRESH_COOKIE_NAME];
    if (rawToken) {
      const session = await db.findOne('sessions', { refreshTokenHash: await sha256Hex(rawToken) });
      if (session) await db.updateById('sessions', session._id, { revoked: true });
    }
    return jsonResponse(request, env, { success: true, message: 'Signed out cleanly' }, 200, undefined, [buildClearRefreshCookie(request)]);
  }

  if (path === '/api/auth/forgot-password' && method === 'POST') {
    return jsonResponse(request, env, {
      success: true,
      message: 'If an authorized account exists for this email, reset instructions have been logged for your administrator.',
    });
  }

  // ---------------- AUTHENTICATED GUARD ----------------
  const user = await authenticateRequest(request, db, env);
  if (!user) {
    return jsonResponse(request, env, { success: false, error: 'Authentication required' }, 401);
  }

  // Authenticated Auth Endpoints
  if (path === '/api/auth/me' && method === 'GET') {
    const u = await db.findById('users', user._id);
    if (!u) return jsonResponse(request, env, { success: false, error: 'User not found' }, 404);
    return jsonResponse(request, env, { success: true, data: sanitizeUser(u) });
  }

  if (path === '/api/auth/profile' && method === 'PUT') {
    const body = await readJsonBody(request);
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(100).optional(),
        phone: z.string().trim().max(40).optional(),
        bio: z.string().trim().max(500).optional(),
        themePreference: z.enum(['light', 'dark']).optional(),
        languagePreference: z.enum(['en', 'so']).optional(),
        vaultAutoLockMinutes: z.number().int().min(1).max(60).optional(),
      })
      .safeParse(body);
    if (!parsed.success) return jsonResponse(request, env, { success: false, error: 'Invalid profile values' }, 400);
    const updated = await db.updateById('users', user._id, parsed.data);
    return jsonResponse(request, env, { success: true, data: updated ? sanitizeUser(updated) : null });
  }

  if (path === '/api/auth/reset-password' && method === 'POST') {
    const body = await readJsonBody(request);
    const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(128) }).safeParse(body);
    if (!parsed.success) return jsonResponse(request, env, { success: false, error: 'New password must be at least 8 characters.' }, 400);
    const fullUser = await db.findById('users', user._id);
    if (!fullUser || !(await verifyPassword(parsed.data.currentPassword, fullUser.passwordHash))) {
      return jsonResponse(request, env, { success: false, error: 'Current password is incorrect.' }, 401);
    }
    await db.updateById('users', user._id, { passwordHash: await hashPassword(parsed.data.newPassword) });
    return jsonResponse(request, env, { success: true, message: 'Password updated successfully.' });
  }

  if (path === '/api/auth/2fa/setup' && method === 'POST') {
    const fullUser = await db.findById('users', user._id);
    if (!fullUser) return jsonResponse(request, env, { success: false, error: 'User not found' }, 404);
    const secret = new OTPAuth.Secret({ size: 20 });
    const totp = new OTPAuth.TOTP({
      issuer: 'LOOL TECHNOLOGY CENTER',
      label: fullUser.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret,
    });
    const svg = await QRCode.toString(totp.toString(), { type: 'svg', margin: 1 });
    const qrDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await db.updateById('users', user._id, {
      twoFactorSecretEnc: await encryptSecret(secret.base32, secrets.vaultRawKey, secrets.vaultFallbackSeed),
    });
    return jsonResponse(request, env, { success: true, data: { qrDataUrl, manualKey: secret.base32 } });
  }

  if (path === '/api/auth/2fa/enable' && method === 'POST') {
    const body = await readJsonBody(request);
    const code = String(body.code || '').trim();
    const fullUser = await db.findById('users', user._id);
    if (!fullUser || !fullUser.twoFactorSecretEnc) {
      return jsonResponse(request, env, { success: false, error: 'Initialize 2FA setup first.' }, 400);
    }
    const base32Secret = await decryptSecret(fullUser.twoFactorSecretEnc, secrets.vaultRawKey, secrets.vaultFallbackSeed);
    const totp = new OTPAuth.TOTP({
      issuer: 'LOOL TECHNOLOGY CENTER',
      label: fullUser.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });
    if (totp.validate({ token: code, window: 1 }) === null) {
      return jsonResponse(request, env, { success: false, error: 'Invalid 6-digit authenticator code.' }, 400);
    }
    await db.updateById('users', user._id, { twoFactorEnabled: true });
    return jsonResponse(request, env, { success: true, message: 'Two-Factor Authentication enabled.' });
  }

  if (path === '/api/auth/2fa/disable' && method === 'POST') {
    const body = await readJsonBody(request);
    const fullUser = await db.findById('users', user._id);
    if (!fullUser || !(await verifyPassword(String(body.password || ''), fullUser.passwordHash))) {
      return jsonResponse(request, env, { success: false, error: 'Password confirmation failed.' }, 401);
    }
    await db.updateById('users', user._id, { twoFactorEnabled: false, twoFactorSecretEnc: '' });
    return jsonResponse(request, env, { success: true, message: 'Two-Factor Authentication disabled.' });
  }

  if (path === '/api/auth/sessions' && method === 'GET') {
    const sessions = await db.find('sessions', { userId: user._id, revoked: false }, { sort: { createdAt: -1 } });
    return jsonResponse(request, env, {
      success: true,
      data: sessions.map((s) => ({
        _id: s._id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        rememberMe: s.rememberMe,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      })),
    });
  }

  if (path.startsWith('/api/auth/sessions/') && method === 'DELETE') {
    const id = path.split('/').pop() || '';
    const session = await db.findById('sessions', id);
    if (!session || session.userId !== user._id) {
      return jsonResponse(request, env, { success: false, error: 'Session not found' }, 404);
    }
    await db.updateById('sessions', session._id, { revoked: true });
    return jsonResponse(request, env, { success: true });
  }

  // ---------------- DASHBOARD, SEARCH & NOTIFICATIONS ----------------
  if (path === '/api/dashboard/analytics' && method === 'GET') {
    const [systems, clients, domains, databases, hosting, tasks, handovers, notifications, activities, payments] =
      await Promise.all([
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
    for (const s of systems) statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;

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
      const key = String(s.startDate || s.createdAt || '').slice(0, 7);
      const bucket = monthlyMap.get(key);
      if (bucket) {
        bucket.systems += 1;
        if (['Live', 'Handed Over', 'Ready for Delivery'].includes(s.status)) bucket.completed += 1;
      }
    }
    for (const p of payments) {
      const key = String(p.paymentDate || p.createdAt || '').slice(0, 7);
      const bucket = monthlyMap.get(key);
      if (bucket && p.currency === 'USD') bucket.revenueUsd += Number(p.amountPaid) || 0;
    }

    return jsonResponse(request, env, {
      success: true,
      data: {
        kpis: {
          totalSystems: systems.length,
          activeSystems: systems.filter((s) => ['Live', 'Maintenance'].includes(s.status)).length,
          inDevelopment: systems.filter((s) => ['Planning', 'Development', 'Testing'].includes(s.status)).length,
          completedSystems: systems.filter((s) => ['Ready for Delivery', 'Live', 'Handed Over'].includes(s.status)).length,
          handedOverSystems: systems.filter((s) => s.status === 'Handed Over').length,
          totalClients: clients.length,
          totalDomains: domains.length,
          totalDatabases: databases.length,
          totalHosting: hosting.length,
          pendingTasks: tasks.filter((t) => t.status !== 'Completed').length,
        },
        infrastructureHealth: {
          systems: {
            total: systems.length,
            operational: systems.filter((s) => ['Live', 'Handed Over'].includes(s.status)).length,
            maintenance: systems.filter((s) => ['Planning', 'Development', 'Testing', 'Ready for Delivery', 'Maintenance'].includes(s.status)).length,
            critical: 0,
            archived: systems.filter((s) => s.status === 'Archived').length,
          },
          domains: {
            total: domains.length,
            operational: domains.filter((d) => d.sslStatus === 'Active').length,
            maintenance: domains.filter((d) => ['Expiring Soon', 'Pending'].includes(d.sslStatus)).length,
            critical: domains.filter((d) => d.sslStatus === 'Expired').length,
            archived: 0,
          },
          hosting: {
            total: hosting.length,
            operational: hosting.filter((h) => h.status === 'Active').length,
            maintenance: hosting.filter((h) => h.status === 'Maintenance').length,
            critical: hosting.filter((h) => h.status === 'Suspended').length,
            archived: hosting.filter((h) => h.status === 'Decommissioned').length,
          },
          databases: {
            total: databases.length,
            operational: databases.filter((d) => d.status === 'Healthy').length,
            maintenance: databases.filter((d) => ['Backup Due', 'Maintenance'].includes(d.status)).length,
            critical: 0,
            archived: databases.filter((d) => d.status === 'Archived').length,
          },
        },
        charts: {
          monthlyActivity: Array.from(monthlyMap.values()),
          statusDistribution: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
        },
        recentSystems: systems.slice(0, 5),
        recentHandovers: handovers.slice(0, 5),
        upcomingDeadlines: tasks.filter((t) => t.status !== 'Completed' && t.deadline).slice(0, 5),
        recentNotifications: notifications.slice(0, 6),
        unreadNotificationsCount: notifications.filter((n) => !n.isRead).length,
        recentActivities: activities,
      },
    });
  }

  if (path === '/api/search' && method === 'GET') {
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    if (q.length < 2) return jsonResponse(request, env, { success: true, data: [] });
    const results: Array<{ id: string; type: string; title: string; subtitle: string; link: string }> = [];
    if (hasPermission(user, 'systems')) {
      for (const s of await db.find('systems')) {
        if ([s.name, s.projectCode, s.category, s.clientName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: s._id, type: 'System', title: s.name, subtitle: `${s.projectCode} · ${s.status}`, link: `/admin/systems/${s._id}` });
        }
      }
    }
    if (hasPermission(user, 'clients')) {
      for (const c of await db.find('clients')) {
        if ([c.clientName, c.companyName, c.email, c.phone].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: c._id, type: 'Client', title: c.clientName, subtitle: c.companyName || c.clientType, link: `/admin/clients/${c._id}` });
        }
      }
    }
    if (hasPermission(user, 'vault')) {
      for (const c of await db.find('credentials')) {
        if ([c.title, c.category, c.serviceProvider, c.systemName].some((v) => String(v || '').toLowerCase().includes(q))) {
          results.push({ id: c._id, type: 'Credential', title: c.title, subtitle: `${c.category} · Vault`, link: '/admin/vault' });
        }
      }
    }
    return jsonResponse(request, env, { success: true, data: results.slice(0, 25) });
  }

  if (path === '/api/activities' && method === 'GET') {
    const limit = Math.min(Number(url.searchParams.get('limit')) || 60, 200);
    return jsonResponse(request, env, { success: true, data: await db.find('activities', {}, { sort: { createdAt: -1 }, limit }) });
  }

  if (path === '/api/notifications' && method === 'GET') {
    return jsonResponse(request, env, { success: true, data: await db.find('notifications', {}, { sort: { createdAt: -1 } }) });
  }
  if (path === '/api/notifications/read-all' && method === 'PUT') {
    const unread = await db.find('notifications', { isRead: false });
    await Promise.all(unread.map((n) => db.updateById('notifications', n._id, { isRead: true })));
    return jsonResponse(request, env, { success: true });
  }
  if (/^\/api\/notifications\/[^/]+\/read$/.test(path) && method === 'PUT') {
    const id = path.split('/')[3];
    return jsonResponse(request, env, { success: true, data: await db.updateById('notifications', id, { isRead: true }) });
  }
  if (path === '/api/contact-messages' && method === 'GET') {
    return jsonResponse(request, env, { success: true, data: await db.find('contact_messages', {}, { sort: { createdAt: -1 } }) });
  }
  if (path.startsWith('/api/contact-messages/') && method === 'PUT') {
    const id = path.split('/').pop() || '';
    const body = await readJsonBody(request);
    const status = String(body.status || 'Reviewed');
    return jsonResponse(request, env, { success: true, data: await db.updateById('contact_messages', id, { status }) });
  }

  // ---------------- SYSTEMS ----------------
  if (path.startsWith('/api/systems')) {
    if (!hasPermission(user, 'systems')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    const parts = path.split('/').filter(Boolean); // ['api','systems', id?, 'export'?]
    if (parts.length === 2 && method === 'GET') {
      const rows = await db.find('systems', {}, { sort: { createdAt: -1 } });
      return jsonResponse(request, env, { success: true, data: rows.map(sanitizeSystem) });
    }
    if (parts.length === 2 && method === 'POST') {
      const body = await readJsonBody(request);
      const count = await db.count('systems');
      const projectCode = body.projectCode || `LOOL-SYS-${String(count + 1).padStart(3, '0')}`;
      const ds = body.databaseSummary;
      const created = await db.create('systems', {
        ...body,
        projectCode,
        website: body.website ? { ...body.website, websiteUrl: sanitizeUrl(body.website.websiteUrl) } : undefined,
        development: body.development ? { ...body.development, githubRepoUrl: sanitizeUrl(body.development.githubRepoUrl) } : undefined,
        databaseSummary: ds
          ? {
              ...ds,
              passwordEnc: ds.password ? await encryptSecret(ds.password, secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
              connectionEnc: ds.connectionString ? await encryptSecret(ds.connectionString, secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
            }
          : undefined,
        createdBy: user._id,
      });
      await logActivity(db, { actorId: user._id, actorName: user.fullName, action: 'Created System', module: 'systems', entityId: created._id, entityName: created.name });
      return jsonResponse(request, env, { success: true, data: sanitizeSystem(created) }, 201);
    }
    if (parts.length === 3 && method === 'GET') {
      const id = parts[2];
      const sys = await db.findById('systems', id);
      if (!sys) return jsonResponse(request, env, { success: false, error: 'System not found' }, 404);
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
      return jsonResponse(request, env, {
        success: true,
        data: {
          system: sanitizeSystem(sys),
          domains,
          hosting,
          databases: databases.map(maskDatabase),
          credentials: credentials.map(maskCredential),
          documents,
          tasks,
          handovers,
          activities,
          client,
        },
      });
    }
    if (parts.length === 4 && parts[3] === 'export' && method === 'GET') {
      const sys = await db.findById('systems', parts[2]);
      if (!sys) return jsonResponse(request, env, { success: false, error: 'System not found' }, 404);
      return jsonResponse(request, env, sanitizeSystem(sys), 200, {
        'Content-Disposition': `attachment; filename="${sys.projectCode || 'system'}-export.json"`,
      });
    }
    if (parts.length === 3 && method === 'PUT') {
      const id = parts[2];
      const body = await readJsonBody(request);
      const updated = await db.updateById('systems', id, body);
      return jsonResponse(request, env, { success: true, data: updated ? sanitizeSystem(updated) : null });
    }
    if (parts.length === 3 && method === 'DELETE') {
      await db.deleteById('systems', parts[2]);
      return jsonResponse(request, env, { success: true });
    }
  }

  // ---------------- CREDENTIALS VAULT ----------------
  if (path.startsWith('/api/credentials')) {
    if (!hasPermission(user, 'vault')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/credentials/key-status' && method === 'GET') {
      const configured = await isVaultKeyConfigured(secrets.vaultRawKey);
      return jsonResponse(request, env, {
        success: true,
        data: {
          isPersistentKeyConfigured: configured,
          algorithm: 'AES-256-GCM',
          keySource: configured
            ? 'Cloudflare Secret (VAULT_ENCRYPTION_KEY)'
            : 'Ephemeral Edge Key (Configure VAULT_ENCRYPTION_KEY via wrangler secret)',
        },
      });
    }
    if (path === '/api/credentials/master-password' && method === 'POST') {
      const body = await readJsonBody(request);
      const fullUser = await db.findById('users', user._id);
      if (!fullUser || !(await verifyPassword(String(body.accountPassword || ''), fullUser.passwordHash))) {
        return jsonResponse(request, env, { success: false, error: 'Account login password is incorrect.' }, 401);
      }
      if (String(body.masterPassword || '').length < 8) {
        return jsonResponse(request, env, { success: false, error: 'Master password must be at least 8 characters.' }, 400);
      }
      await db.updateById('users', user._id, { masterPasswordHash: await hashPassword(String(body.masterPassword)) });
      return jsonResponse(request, env, { success: true, message: 'Vault Master Password saved.' });
    }
    if (path === '/api/credentials/unlock' && method === 'POST') {
      const body = await readJsonBody(request);
      const fullUser = await db.findById('users', user._id);
      if (!fullUser) return jsonResponse(request, env, { success: false, error: 'User not found' }, 404);
      const targetHash = fullUser.masterPasswordHash || fullUser.passwordHash;
      if (!(await verifyPassword(String(body.password || ''), targetHash))) {
        return jsonResponse(request, env, { success: false, error: 'Invalid Master Password.' }, 401);
      }
      const ttlMinutes = fullUser.vaultAutoLockMinutes || 5;
      const vaultToken = await signJwt({ sub: user._id, purpose: 'vault' }, secrets.jwtSecret, ttlMinutes * 60);
      return jsonResponse(request, env, { success: true, data: { vaultToken, expiresInMinutes: ttlMinutes } });
    }
    if (path === '/api/credentials/generate-password' && method === 'POST') {
      return jsonResponse(request, env, { success: true, data: { password: generateStrongPassword(20) } });
    }

    const parts = path.split('/').filter(Boolean); // ['api','credentials', id?, 'reveal'?]
    if (parts.length === 2 && method === 'GET') {
      const rows = await db.find('credentials', {}, { sort: { updatedAt: -1 } });
      return jsonResponse(request, env, { success: true, data: rows.map(maskCredential) }, 200, { 'Cache-Control': 'no-store' });
    }
    if (parts.length === 2 && method === 'POST') {
      const body = await readJsonBody(request);
      const created = await db.create('credentials', {
        title: String(body.title || ''),
        systemId: String(body.systemId || ''),
        systemName: String(body.systemName || ''),
        category: String(body.category || 'Other Credentials'),
        serviceProvider: String(body.serviceProvider || ''),
        loginUrl: sanitizeUrl(body.loginUrl),
        username: String(body.username || ''),
        email: String(body.email || ''),
        passwordEnc: body.password ? await encryptSecret(String(body.password), secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
        apiKeyEnc: body.apiKey ? await encryptSecret(String(body.apiKey), secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
        secretKeyEnc: body.secretKey ? await encryptSecret(String(body.secretKey), secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
        notes: String(body.notes || ''),
        expirationDate: String(body.expirationDate || ''),
        ownerName: String(body.ownerName || user.fullName),
        handoverStatus: String(body.handoverStatus || 'Under LOOL Control'),
        history: [{ changedAt: new Date().toISOString(), changedBy: user.fullName, summary: 'Encrypted with AES-256-GCM' }],
        createdBy: user._id,
      });
      return jsonResponse(request, env, { success: true, data: maskCredential(created) }, 201);
    }
    if (parts.length === 4 && parts[3] === 'reveal' && method === 'POST') {
      const vaultToken = request.headers.get('X-Vault-Token') || '';
      let validVault = false;
      try {
        const decoded = await verifyJwt<{ sub: string; purpose?: string }>(vaultToken, secrets.jwtSecret);
        validVault = decoded.purpose === 'vault' && decoded.sub === user._id;
      } catch {
        validVault = false;
      }
      if (!validVault) {
        return jsonResponse(request, env, { success: false, error: 'Vault locked. Please verify Master Password.' }, 403);
      }
      const doc = await db.findById('credentials', parts[2]);
      if (!doc) return jsonResponse(request, env, { success: false, error: 'Credential not found' }, 404);
      const password = doc.passwordEnc ? await decryptSecret(doc.passwordEnc, secrets.vaultRawKey, secrets.vaultFallbackSeed) : '';
      const apiKey = doc.apiKeyEnc ? await decryptSecret(doc.apiKeyEnc, secrets.vaultRawKey, secrets.vaultFallbackSeed) : '';
      const secretKey = doc.secretKeyEnc ? await decryptSecret(doc.secretKeyEnc, secrets.vaultRawKey, secrets.vaultFallbackSeed) : '';
      return jsonResponse(request, env, { success: true, data: { password, apiKey, secretKey } }, 200, { 'Cache-Control': 'no-store' });
    }
    if (parts.length === 3 && method === 'PUT') {
      const body = await readJsonBody(request);
      const updates: Record<string, any> = { ...body };
      delete updates.password;
      delete updates.apiKey;
      delete updates.secretKey;
      if (body.password) updates.passwordEnc = await encryptSecret(String(body.password), secrets.vaultRawKey, secrets.vaultFallbackSeed);
      if (body.apiKey) updates.apiKeyEnc = await encryptSecret(String(body.apiKey), secrets.vaultRawKey, secrets.vaultFallbackSeed);
      if (body.secretKey) updates.secretKeyEnc = await encryptSecret(String(body.secretKey), secrets.vaultRawKey, secrets.vaultFallbackSeed);
      const updated = await db.updateById('credentials', parts[2], updates);
      return jsonResponse(request, env, { success: true, data: updated ? maskCredential(updated) : null });
    }
    if (parts.length === 3 && method === 'DELETE') {
      await db.deleteById('credentials', parts[2]);
      return jsonResponse(request, env, { success: true });
    }
  }

  // ---------------- CLIENTS, DOMAINS, HOSTING, DATABASES, TASKS, HANDOVERS, PAYMENTS ----------------
  const simpleCrudCollections: Array<{ prefix: string; col: any; perm: string }> = [
    { prefix: '/api/domains', col: 'domains', perm: 'domains' },
    { prefix: '/api/hosting', col: 'hosting_services', perm: 'hosting' },
    { prefix: '/api/tasks', col: 'tasks', perm: 'tasks' },
    { prefix: '/api/handovers', col: 'handovers', perm: 'handovers' },
  ];

  for (const cfg of simpleCrudCollections) {
    if (path === cfg.prefix && method === 'GET') {
      if (!hasPermission(user, cfg.perm)) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
      return jsonResponse(request, env, { success: true, data: await db.find(cfg.col, {}, { sort: { createdAt: -1 } }) });
    }
    if (path === cfg.prefix && method === 'POST') {
      if (!hasPermission(user, cfg.perm)) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
      const body = await readJsonBody(request);
      const created = await db.create(cfg.col, { ...body, createdBy: user._id });
      return jsonResponse(request, env, { success: true, data: created }, 201);
    }
    if (path.startsWith(`${cfg.prefix}/`) && method === 'PUT') {
      if (!hasPermission(user, cfg.perm)) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
      const id = path.split('/').pop() || '';
      const body = await readJsonBody(request);
      return jsonResponse(request, env, { success: true, data: await db.updateById(cfg.col, id, body) });
    }
    if (path.startsWith(`${cfg.prefix}/`) && method === 'DELETE') {
      if (!hasPermission(user, cfg.perm)) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
      await db.deleteById(cfg.col, path.split('/').pop() || '');
      return jsonResponse(request, env, { success: true });
    }
  }

  if (path.startsWith('/api/clients')) {
    if (!hasPermission(user, 'clients')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/clients' && method === 'GET') {
      const [clients, systems, payments] = await Promise.all([db.find('clients', {}, { sort: { createdAt: -1 } }), db.find('systems'), db.find('payments')]);
      const enriched = clients.map((c) => {
        const cs = systems.filter((s) => s.clientId === c._id);
        const cp = payments.filter((p) => p.clientId === c._id);
        const totalValue = cs.reduce((sum, s) => sum + (Number(s.projectValue) || 0), 0);
        const amountPaid = cp.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
        return {
          ...c,
          stats: {
            totalProjects: cs.length,
            activeProjects: cs.filter((s) => ['Planning', 'Development', 'Testing', 'Live'].includes(s.status)).length,
            completedProjects: cs.filter((s) => ['Ready for Delivery', 'Live', 'Handed Over'].includes(s.status)).length,
            handedOverProjects: cs.filter((s) => s.status === 'Handed Over').length,
            totalValue,
            amountPaid,
            remainingBalance: Math.max(0, totalValue - amountPaid),
          },
        };
      });
      return jsonResponse(request, env, { success: true, data: enriched });
    }
    if (path === '/api/clients' && method === 'POST') {
      const body = await readJsonBody(request);
      return jsonResponse(request, env, { success: true, data: await db.create('clients', { ...body, createdBy: user._id }) }, 201);
    }
    const id = path.split('/').pop() || '';
    if (method === 'GET') {
      const client = await db.findById('clients', id);
      if (!client) return jsonResponse(request, env, { success: false, error: 'Client not found' }, 404);
      const [systems, payments, documents] = await Promise.all([
        db.find('systems', { clientId: id }),
        db.find('payments', { clientId: id }),
        db.find('documents', { clientId: id }),
      ]);
      const totalValue = systems.reduce((sum, s) => sum + (Number(s.projectValue) || 0), 0);
      const amountPaid = payments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
      return jsonResponse(request, env, {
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
    }
    if (method === 'PUT') return jsonResponse(request, env, { success: true, data: await db.updateById('clients', id, await readJsonBody(request)) });
    if (method === 'DELETE') {
      await db.deleteById('clients', id);
      return jsonResponse(request, env, { success: true });
    }
  }

  if (path.startsWith('/api/databases')) {
    if (!hasPermission(user, 'databases')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/databases' && method === 'GET') {
      const rows = await db.find('databases', {}, { sort: { createdAt: -1 } });
      return jsonResponse(request, env, { success: true, data: rows.map(maskDatabase) });
    }
    if (path === '/api/databases' && method === 'POST') {
      const body = await readJsonBody(request);
      const { password, connectionString, ...rest } = body;
      const created = await db.create('databases', {
        ...rest,
        passwordEnc: password ? await encryptSecret(String(password), secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
        connectionStringEnc: connectionString ? await encryptSecret(String(connectionString), secrets.vaultRawKey, secrets.vaultFallbackSeed) : '',
      });
      return jsonResponse(request, env, { success: true, data: maskDatabase(created) }, 201);
    }
    const id = path.split('/').pop() || '';
    if (method === 'PUT') {
      const body = await readJsonBody(request);
      const { password, connectionString, ...rest } = body;
      const updates: Record<string, any> = { ...rest };
      if (password) updates.passwordEnc = await encryptSecret(String(password), secrets.vaultRawKey, secrets.vaultFallbackSeed);
      if (connectionString) updates.connectionStringEnc = await encryptSecret(String(connectionString), secrets.vaultRawKey, secrets.vaultFallbackSeed);
      const updated = await db.updateById('databases', id, updates);
      return jsonResponse(request, env, { success: true, data: updated ? maskDatabase(updated) : null });
    }
    if (method === 'DELETE') {
      await db.deleteById('databases', id);
      return jsonResponse(request, env, { success: true });
    }
  }

  if (path.startsWith('/api/payments')) {
    if (!hasPermission(user, 'finance')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/payments' && method === 'GET') {
      const rows = await db.find('payments', {}, { sort: { paymentDate: -1 } });
      return jsonResponse(request, env, {
        success: true,
        data: {
          payments: rows,
          summary: {
            totalUsdPaid: rows.filter((r) => r.currency === 'USD').reduce((acc, r) => acc + Number(r.amountPaid || 0), 0),
            totalSosPaid: rows.filter((r) => r.currency === 'SOS').reduce((acc, r) => acc + Number(r.amountPaid || 0), 0),
            outstandingUsd: rows.filter((r) => r.currency === 'USD').reduce((acc, r) => acc + Number(r.remainingBalance || 0), 0),
          },
        },
      });
    }
    if (path === '/api/payments' && method === 'POST') {
      const body = await readJsonBody(request);
      const count = await db.count('payments');
      const receiptNumber = `LOOL-RCP-${String(count + 101).padStart(4, '0')}`;
      const remainingBalance = Math.max(0, Number(body.projectPrice || 0) - Number(body.amountPaid || 0));
      const created = await db.create('payments', { ...body, receiptNumber, remainingBalance });
      return jsonResponse(request, env, { success: true, data: created }, 201);
    }
    if (method === 'DELETE') {
      await db.deleteById('payments', path.split('/').pop() || '');
      return jsonResponse(request, env, { success: true });
    }
  }

  // ---------------- DOCUMENTS (R2 or Edge Blob) ----------------
  if (path.startsWith('/api/documents')) {
    if (!hasPermission(user, 'documents')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/documents' && method === 'GET') {
      const rows = await db.find('documents', {}, { sort: { createdAt: -1 } });
      return jsonResponse(request, env, { success: true, data: rows.map(({ blobBase64: _b, ...rest }) => rest) });
    }
    if (path === '/api/documents' && method === 'POST') {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return jsonResponse(request, env, { success: false, error: 'Please select a valid file to upload.' }, 400);
      }
      const typedFile = file as File;
      const bytes = new Uint8Array(await typedFile.arrayBuffer());
      const storedName = `${Date.now()}-${randomHex(8)}-${typedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      if (env.BUCKET) {
        await env.BUCKET.put(`documents/${storedName}`, bytes);
      }
      const created = await db.create('documents', {
        title: String(formData.get('title') || typedFile.name),
        fileName: typedFile.name,
        storedName,
        mimeType: typedFile.type || 'application/octet-stream',
        sizeBytes: bytes.byteLength,
        category: String(formData.get('category') || 'Project Documentation'),
        systemId: String(formData.get('systemId') || ''),
        systemName: String(formData.get('systemName') || ''),
        clientId: String(formData.get('clientId') || ''),
        clientName: String(formData.get('clientName') || ''),
        uploadedBy: user.fullName,
        blobBase64: env.BUCKET ? '' : bytesToBase64(bytes),
      });
      const { blobBase64: _b, ...safeDoc } = created;
      return jsonResponse(request, env, { success: true, data: safeDoc }, 201);
    }
    if (path.endsWith('/download') && method === 'GET') {
      const id = path.split('/')[3];
      const doc = await db.findById('documents', id);
      if (!doc) return jsonResponse(request, env, { success: false, error: 'Document not found' }, 404);
      let fileBytes: Uint8Array | null = null;
      if (env.BUCKET && doc.storedName) {
        const obj = await env.BUCKET.get(`documents/${doc.storedName}`);
        if (obj) fileBytes = new Uint8Array(await obj.arrayBuffer());
      } else if (doc.blobBase64) {
        fileBytes = base64ToBytes(doc.blobBase64);
      }
      if (!fileBytes) return jsonResponse(request, env, { success: false, error: 'File missing' }, 404);
      const headers = buildCorsHeaders(request, env);
      headers.set('Content-Type', doc.mimeType || 'application/octet-stream');
      headers.set('Content-Disposition', `attachment; filename="${doc.fileName || 'document'}"`);
      return new Response(fileBytes.slice().buffer, { status: 200, headers });
    }
    const id = path.split('/').pop() || '';
    if (method === 'PUT') {
      const body = await readJsonBody(request);
      return jsonResponse(request, env, { success: true, data: await db.updateById('documents', id, { title: String(body.title || '') }) });
    }
    if (method === 'DELETE') {
      const doc = await db.findById('documents', id);
      if (doc && env.BUCKET && doc.storedName) await env.BUCKET.delete(`documents/${doc.storedName}`);
      await db.deleteById('documents', id);
      return jsonResponse(request, env, { success: true });
    }
  }

  // ---------------- ENCRYPTED BACKUPS ----------------
  if (path.startsWith('/api/backups')) {
    if (!hasPermission(user, 'backups')) return jsonResponse(request, env, { success: false, error: 'Access denied' }, 403);
    if (path === '/api/backups' && method === 'GET') {
      const rows = await db.find('backup_records', {}, { sort: { createdAt: -1 } });
      return jsonResponse(request, env, { success: true, data: rows.map(({ archiveEnc: _a, ...rest }) => rest) });
    }
    if (path === '/api/backups' && method === 'POST') {
      const body = await readJsonBody(request);
      const snapshot = await db.exportAll();
      const jsonPayload = JSON.stringify({ exportedAt: new Date().toISOString(), collections: snapshot });
      const checksumSha256 = await sha256Hex(jsonPayload);
      const encryptedContent = await encryptSecret(jsonPayload, secrets.vaultRawKey, secrets.vaultFallbackSeed);
      const fileName = `lool-backup-${Date.now()}.enc.json`;
      if (env.BUCKET) await env.BUCKET.put(`backups/${fileName}`, encryptedContent);
      const record = await db.create('backup_records', {
        backupName: fileName,
        backupType: body.backupType === 'Scheduled' ? 'Scheduled' : 'Manual',
        storageLocation: env.BUCKET ? `Cloudflare R2 (${fileName})` : `Edge Encrypted Vault (${fileName})`,
        encrypted: true,
        verified: true,
        checksumSha256,
        sizeBytes: new TextEncoder().encode(encryptedContent).byteLength,
        collectionsCount: Object.keys(snapshot).length,
        recordsCount: Object.values(snapshot).reduce((s, list) => s + list.length, 0),
        status: 'Verified',
        createdBy: user.fullName,
        archiveEnc: env.BUCKET ? '' : encryptedContent,
      });
      const { archiveEnc: _a, ...safeRecord } = record;
      return jsonResponse(request, env, { success: true, data: safeRecord }, 201);
    }
    if (path.endsWith('/restore') && method === 'POST') {
      if (user.role !== 'Super Admin') return jsonResponse(request, env, { success: false, error: 'Super Admin required' }, 403);
      const id = path.split('/')[3];
      const record = await db.findById('backup_records', id);
      if (!record) return jsonResponse(request, env, { success: false, error: 'Backup record not found' }, 404);
      let encrypted = record.archiveEnc || '';
      if (env.BUCKET) {
        const obj = await env.BUCKET.get(`backups/${record.backupName}`);
        if (obj) encrypted = await obj.text();
      }
      const decrypted = await decryptSecret(encrypted, secrets.vaultRawKey, secrets.vaultFallbackSeed);
      if ((await sha256Hex(decrypted)) !== record.checksumSha256) {
        return jsonResponse(request, env, { success: false, error: 'Backup checksum verification failed.' }, 422);
      }
      const parsed = JSON.parse(decrypted);
      await db.restoreAll(parsed.collections);
      await db.updateById('backup_records', record._id, { status: 'Restored' });
      return jsonResponse(request, env, { success: true, message: 'Backup verified and restored successfully.' });
    }
  }

  // ---------------- SETTINGS & USERS ----------------
  if (path === '/api/settings' && method === 'GET') {
    return jsonResponse(request, env, { success: true, data: await db.findOne('settings', { singletonKey: 'company_settings' }) });
  }
  if (path === '/api/settings' && method === 'PUT') {
    if (!['Super Admin', 'Admin'].includes(user.role)) return jsonResponse(request, env, { success: false, error: 'Admin required' }, 403);
    const existing = await db.findOne('settings', { singletonKey: 'company_settings' });
    if (!existing) return jsonResponse(request, env, { success: false, error: 'Settings not initialized' }, 404);
    const updated = await db.updateById('settings', existing._id, await readJsonBody(request));
    return jsonResponse(request, env, { success: true, data: updated });
  }
  if (path === '/api/users' && method === 'GET') {
    if (!['Super Admin', 'Admin'].includes(user.role)) return jsonResponse(request, env, { success: false, error: 'Admin required' }, 403);
    const users = await db.find('users', {}, { sort: { createdAt: -1 } });
    return jsonResponse(request, env, { success: true, data: users.map(sanitizeUser) });
  }
  if (path === '/api/users' && method === 'POST') {
    if (user.role !== 'Super Admin') return jsonResponse(request, env, { success: false, error: 'Super Admin required' }, 403);
    const body = await readJsonBody(request);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || String(body.password || '').length < 8) {
      return jsonResponse(request, env, { success: false, error: 'Valid email and password (min 8 chars) required.' }, 400);
    }
    if (await db.findOne('users', { email })) {
      return jsonResponse(request, env, { success: false, error: 'An account with this email already exists.' }, 409);
    }
    const created = await db.create('users', {
      fullName: String(body.fullName || 'Team Member'),
      email,
      passwordHash: await hashPassword(String(body.password)),
      role: body.role || 'Employee',
      permissions: body.role === 'Super Admin' ? ['all'] : Array.isArray(body.permissions) ? body.permissions : [],
      phone: String(body.phone || ''),
      isActive: true,
      twoFactorEnabled: false,
      themePreference: 'light',
      languagePreference: 'en',
    });
    return jsonResponse(request, env, { success: true, data: sanitizeUser(created) }, 201);
  }
  if (path.startsWith('/api/users/') && method === 'PUT') {
    if (user.role !== 'Super Admin') return jsonResponse(request, env, { success: false, error: 'Super Admin required' }, 403);
    const id = path.split('/').pop() || '';
    const body = await readJsonBody(request);
    const updates: Record<string, any> = {};
    if (body.fullName) updates.fullName = String(body.fullName);
    if (body.role) updates.role = body.role;
    if (Array.isArray(body.permissions)) updates.permissions = body.permissions;
    if (typeof body.isActive === 'boolean') updates.isActive = body.isActive;
    if (body.newPassword && String(body.newPassword).length >= 8) {
      updates.passwordHash = await hashPassword(String(body.newPassword));
    }
    const updated = await db.updateById('users', id, updates);
    return jsonResponse(request, env, { success: true, data: updated ? sanitizeUser(updated) : null });
  }
  if (path.startsWith('/api/users/') && method === 'DELETE') {
    if (user.role !== 'Super Admin') return jsonResponse(request, env, { success: false, error: 'Super Admin required' }, 403);
    const id = path.split('/').pop() || '';
    if (id === user._id) return jsonResponse(request, env, { success: false, error: 'Cannot delete own Super Admin account.' }, 400);
    await db.deleteById('users', id);
    return jsonResponse(request, env, { success: true });
  }

  return jsonResponse(request, env, { success: false, error: `Endpoint not found: ${method} ${path}` }, 404);
}

export default {
  async fetch(request: Request, env: EdgeEnv, _ctx?: EdgeExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api')) {
      try {
        return await handleApiRequest(request, env);
      } catch (err: any) {
        return jsonResponse(request, env, { success: false, error: err?.message || 'Unexpected edge error' }, 500);
      }
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('LOOL TECHNOLOGY CENTER Edge Worker Ready', { status: 200 });
  },
};
