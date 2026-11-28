import fs from 'fs';
import path from 'path';
import worker from './worker.ts';
import type { EdgeEnv } from './edgeTypes.ts';

declare const Bun: {
  file(path: string): BodyInit;
  serve(options: { port: number; hostname: string; fetch: (request: Request) => Promise<Response> | Response }): void;
};

const port = Number(process.env.PORT) || 3000;
const distDir = path.resolve(import.meta.dirname, '..', 'dist');

const edgeEnv: EdgeEnv = {
  NODE_ENV: process.env.NODE_ENV || 'production',
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  VAULT_ENCRYPTION_KEY: process.env.VAULT_ENCRYPTION_KEY,
  FRONTEND_URL: process.env.FRONTEND_URL,
  APP_URL: process.env.APP_URL,
  ADMIN_INITIAL_EMAIL: process.env.ADMIN_INITIAL_EMAIL,
  ADMIN_INITIAL_PASSWORD: process.env.ADMIN_INITIAL_PASSWORD,
  ADMIN_INITIAL_NAME: process.env.ADMIN_INITIAL_NAME,
  ASSETS: {
    async fetch(input: Request | string): Promise<Response> {
      const reqUrl = typeof input === 'string' ? new URL(input) : new URL(input.url);
      let filePath = path.join(distDir, reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        return new Response('Build not found. Run bun run build first.', { status: 404 });
      }
      return new Response(Bun.file(filePath));
    },
  },
};

Bun.serve({
  port,
  hostname: '0.0.0.0',
  fetch(request: Request) {
    return worker.fetch(request, edgeEnv);
  },
});

console.log(`LOOL TECHNOLOGY CENTER (Bun Edge Runtime) running on http://0.0.0.0:${port}`);
