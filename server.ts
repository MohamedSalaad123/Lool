import cookieParser from 'cookie-parser';
import cors from 'cors';
import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { env } from './backend/src/config/env.ts';
import { connectDatabase } from './backend/src/db/repository.ts';
import { apiLimiter } from './backend/src/middleware/auth.ts';
import authRoutes from './backend/src/routes/authRoutes.ts';
import dashboardRoutes from './backend/src/routes/dashboardRoutes.ts';
import documentsAndBackupRoutes from './backend/src/routes/documentsAndBackupRoutes.ts';
import operationsRoutes from './backend/src/routes/operationsRoutes.ts';
import publicRoutes from './backend/src/routes/publicRoutes.ts';
import systemsRoutes from './backend/src/routes/systemsRoutes.ts';

async function bootstrap() {
  await connectDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  const allowedOrigins = new Set<string>();
  if (env.frontendUrl) allowedOrigins.add(env.frontendUrl);
  if (env.appUrl) allowedOrigins.add(env.appUrl);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.has(origin) ||
          origin.includes('localhost') ||
          origin.endsWith('.run.app') ||
          origin.endsWith('.vercel.app') ||
          origin.endsWith('.workers.dev') ||
          origin.endsWith('.pages.dev')
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);

  // API Routes
  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/systems', systemsRoutes);
  app.use('/api/credentials', (await import('./backend/src/routes/vaultRoutes.ts')).default);
  app.use('/api', dashboardRoutes);
  app.use('/api', operationsRoutes);
  app.use('/api', documentsAndBackupRoutes);

  // Centralized API Error Handler (never leak stack traces or secrets)
  app.use('/api', (err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err?.status || 500;
    const message = err?.message || 'Unexpected server error';
    res.status(status).json({ success: false, error: message });
  });

  if (!env.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`LOOL TECHNOLOGY CENTER running on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
