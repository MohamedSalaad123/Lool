import crypto from 'crypto';
import path from 'path';

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');
const ephemeralVaultKey = crypto.randomBytes(32);

function parseVaultKey(raw?: string): { key: Buffer; configured: boolean } {
  if (!raw || !raw.trim()) {
    return { key: ephemeralVaultKey, configured: false };
  }
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return { key: Buffer.from(trimmed, 'hex'), configured: true };
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return { key: b64, configured: true };
  }
  // Derive a 32-byte key deterministically from arbitrary passphrase via SHA-256
  return {
    key: crypto.createHash('sha256').update(trimmed, 'utf8').digest(),
    configured: true,
  };
}

const vaultKeyResult = parseVaultKey(process.env.VAULT_ENCRYPTION_KEY);

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  jwtRefreshSecret: (process.env.JWT_REFRESH_SECRET || '').trim() || ephemeralRefreshSecret,
  vaultKey: vaultKeyResult.key,
  isVaultKeyConfigured: vaultKeyResult.configured,
  frontendUrl: (process.env.FRONTEND_URL || '').trim(),
  appUrl: (process.env.APP_URL || '').trim(),
  adminInitialEmail: (process.env.ADMIN_INITIAL_EMAIL || '').trim().toLowerCase(),
  adminInitialPassword: (process.env.ADMIN_INITIAL_PASSWORD || '').trim(),
  adminInitialName: (process.env.ADMIN_INITIAL_NAME || 'LOOL Founder').trim(),
  fileStorageDir: path.resolve(process.cwd(), process.env.FILE_STORAGE_DIR || './uploads'),
  backupStorageDir: path.resolve(process.cwd(), process.env.BACKUP_STORAGE_DIR || './backups'),
  dataDir: path.resolve(process.cwd(), './backend/data'),
};
