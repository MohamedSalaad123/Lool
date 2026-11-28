# Installation & MongoDB Atlas Setup Guide

## 1. Install Dependencies

```bash
npm install
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env` and populate your secrets:

- `DATABASE_URL`: MongoDB Atlas SRV connection string (e.g., `mongodb+srv://user:pass@cluster.mongodb.net/lool_center?retryWrites=true&w=majority`).
- `JWT_SECRET`: Strong 64-character hex secret.
- `JWT_REFRESH_SECRET`: Separate strong 64-character hex secret.
- `VAULT_ENCRYPTION_KEY`: Strong 64-character hex (32-byte) key for AES-256-GCM encryption.

## 3. Run Development Server

```bash
npm run dev
```

Visit `http://localhost:3000`. On first visit to `/login`, initialize your Super Admin owner account (or configure `ADMIN_INITIAL_EMAIL` and `ADMIN_INITIAL_PASSWORD` in `.env`).
