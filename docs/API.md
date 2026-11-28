# REST API Reference

Base Path: `/api`

## Health & Public Endpoints

- `GET /api/health` — Service and database connectivity status.
- `GET /api/public/portfolio` — Returns public showcase systems (`isPublic: true`) with private fields stripped.
- `GET /api/public/stats` — Non-confidential aggregate counts.
- `POST /api/public/contact` — Validated public inquiry submission with rate limit and honeypot check.

## Authentication & Sessions

- `GET /api/auth/setup-status` — Checks if initial Super Admin account needs setup.
- `POST /api/auth/setup` — One-time Super Admin bootstrap.
- `POST /api/auth/login` — Email/password login (`scrypt` + account lockout).
- `POST /api/auth/verify-2fa` — Verifies 6-digit TOTP code.
- `POST /api/auth/refresh` — Rotates HttpOnly refresh cookie and issues a fresh access JWT.
- `POST /api/auth/logout` — Revokes session and clears refresh cookie.
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password`
- `POST /api/auth/2fa/setup`, `POST /api/auth/2fa/enable`, `POST /api/auth/2fa/disable`
- `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`

## Protected Workspace Endpoints

- `GET /api/dashboard/analytics`
- `GET /api/search?q=...`
- `GET/POST/PUT/DELETE /api/systems`, `GET /api/systems/:id`, `GET /api/systems/:id/export`
- `GET/POST /api/credentials`, `POST /api/credentials/unlock`, `POST /api/credentials/:id/reveal`, `PUT/DELETE /api/credentials/:id`
- `GET/POST/PUT/DELETE /api/clients`, `GET /api/clients/:id`
- `GET/POST/PUT/DELETE /api/domains`
- `GET/POST/PUT/DELETE /api/hosting`
- `GET/POST/PUT/DELETE /api/databases`
- `GET/POST/PUT/DELETE /api/tasks`
- `GET/POST/PUT/DELETE /api/handovers`
- `GET/POST/DELETE /api/payments`
- `GET/POST/PUT/DELETE /api/documents`, `GET /api/documents/:id/download`
- `GET/POST /api/backups`, `POST /api/backups/:id/restore`
- `GET/PUT /api/settings`, `GET/POST/PUT/DELETE /api/users`
