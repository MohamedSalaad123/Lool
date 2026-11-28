import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { db } from '../db/repository.ts';

export interface AuthUser {
  _id: string;
  fullName: string;
  email: string;
  role: 'Super Admin' | 'Admin' | 'Employee';
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts. Please try again later.' },
});

export const vaultLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Rate limit exceeded on credential vault access.' },
});

export const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many contact submissions. Please wait before sending another message.' },
});

export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

export function verifyOriginOrXhr(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const xhrHeader = req.get('X-Requested-With');
  const origin = req.get('Origin');
  const host = req.get('X-Forwarded-Host') || req.get('Host');

  if (xhrHeader === 'XMLHttpRequest') {
    return next();
  }
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return next();
      if (env.frontendUrl && new URL(env.frontendUrl).host === originHost) return next();
    } catch {
      // fall through
    }
  }
  if (!origin && !req.cookies?.lool_refresh_token) {
    // Allow direct Bearer API clients with no cookie reliance
    return next();
  }
  res.status(403).json({ success: false, error: 'CSRF verification failed' });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { sub: string; purpose?: string };
    if (payload.purpose && payload.purpose !== 'access') {
      res.status(401).json({ success: false, error: 'Invalid access token type' });
      return;
    }

    const user = await db.findById('users', payload.sub);
    if (!user || !user.isActive) {
      res.status(401).json({ success: false, error: 'Account inactive or not found' });
      return;
    }

    req.user = {
      _id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
    };
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Session expired or invalid token' });
  }
}

export function requireRole(...allowedRoles: Array<'Super Admin' | 'Admin' | 'Employee'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ success: false, error: 'Insufficient role privileges' });
      return;
    }
    next();
  };
}

export function requirePermission(moduleKey: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }
    if (req.user.role === 'Super Admin' || req.user.permissions.includes('all') || req.user.permissions.includes(moduleKey)) {
      return next();
    }
    res.status(403).json({ success: false, error: `Access denied for module: ${moduleKey}` });
  };
}
