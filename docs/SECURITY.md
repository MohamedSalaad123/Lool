# Security & Key Recovery Architecture

## Encryption & Key Management
- **Password Vault & Database Secrets**: Encrypted with **AES-256-GCM** using a unique 96-bit random IV per secret and verified authentication tags.
- **Key Isolation**: `VAULT_ENCRYPTION_KEY` lives exclusively in server environment secrets and is **never** written to MongoDB or backup archives.
- **Key Backup & Recovery**: Store a copy of `VAULT_ENCRYPTION_KEY` in an offline hardware security module or enterprise secret manager. Losing `VAULT_ENCRYPTION_KEY` renders encrypted vault credentials unrecoverable.

## Authentication & Access Control
- **Password Hashing**: `crypto.scrypt` (N=16384, r=8, p=1) with 16-byte random salt and `crypto.timingSafeEqual`.
- **Sessions**: 15-minute access JWT held strictly in React memory paired with rotating `HttpOnly; Secure; SameSite=None; Partitioned` refresh cookies tracked in the `sessions` collection.
- **Two-Factor Authentication**: RFC 6238 TOTP secrets encrypted at rest with AES-256-GCM.
- **Account Lockout & Rate Limiting**: Automatic 15-minute lockout after 5 failed sign-in attempts plus tiered rate limiters on auth, vault reveal, and public contact routes.
- **Vault Auto-Lock**: Master Password verification issues a short-lived vault unlock token that automatically expires after inactivity.
