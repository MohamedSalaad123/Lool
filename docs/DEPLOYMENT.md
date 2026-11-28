# Production Deployment Guide

## 1. Cloudflare Workers + D1 + R2 (Recommended Edge Deployment with Bun)
1. Install dependencies using Bun:
   `bun install`
2. Create a Cloudflare D1 database and apply the schema:
   - `bunx wrangler d1 create lool-db`
   - Update `wrangler.toml` with the returned `database_id` and uncomment `[[d1_databases]]`.
   - `bunx wrangler d1 execute lool-db --remote --file=cloudflare/d1-schema.sql`
3. Optional R2 storage for uploaded documents & encrypted backups:
   - `bunx wrangler r2 bucket create lool-storage`
   - Uncomment `[[r2_buckets]]` in `wrangler.toml`.
4. Configure production secrets via Wrangler:
   - `bunx wrangler secret put JWT_SECRET`
   - `bunx wrangler secret put JWT_REFRESH_SECRET`
   - `bunx wrangler secret put VAULT_ENCRYPTION_KEY`
5. Build and deploy with Bun:
   - `bun run cf:deploy`

## 2. Cloudflare Pages (Alternative)
1. Connect repository to Cloudflare Pages:
   - **Build command**: `bun run build`
   - **Build output directory**: `dist`
2. Bind D1 (`DB`) and optional R2 (`BUCKET`) plus `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `VAULT_ENCRYPTION_KEY` in Cloudflare Pages Settings; `/functions/api/[[path]].ts` routes `/api/*` automatically.

## 3. Running with Bun Directly (Local / VPS / Container)
- Development server: `bun run dev:bun`
- Production server (`server.ts`): `bun run build && bun run start:bun`
- Native Bun Edge runtime (`cloudflare/bun-serve.ts`): `bun run build && bun run edge:bun`

## 4. MongoDB Atlas + Node.js / Render (Optional)
1. Deploy as a Node.js Web Service (`npm install && npm run build`, start `npm run start`).
2. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `VAULT_ENCRYPTION_KEY`.
