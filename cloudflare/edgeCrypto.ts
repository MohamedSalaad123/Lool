const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return base64ToBytes(padded);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function randomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(input)));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(saltBytes),
      iterations: 100000,
    },
    keyMaterial,
    256
  );

  return `pbkdf2:${saltHex}:${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, hashHex] = parts;
    const saltBytes = hexToBytes(saltHex);
    const expected = hexToBytes(hashHex);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      toArrayBuffer(encoder.encode(password)),
      'PBKDF2',
      false,
      ['deriveBits']
    );

    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: toArrayBuffer(saltBytes),
        iterations: 100000,
      },
      keyMaterial,
      256
    );
    return constantTimeEqual(new Uint8Array(derived), expected);
  }
  return false;
}

async function resolveVaultCryptoKey(rawKey?: string, fallbackSeed = 'lool-edge-ephemeral'): Promise<{ key: CryptoKey; configured: boolean }> {
  const trimmed = (rawKey || '').trim();
  let keyBytes: Uint8Array;
  let configured = false;

  if (trimmed) {
    configured = true;
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      keyBytes = hexToBytes(trimmed);
    } else {
      let decoded: Uint8Array | null = null;
      try {
        decoded = base64ToBytes(trimmed);
      } catch {
        decoded = null;
      }
      if (decoded && decoded.length === 32) {
        keyBytes = decoded;
      } else {
        const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(trimmed)));
        keyBytes = new Uint8Array(digest);
      }
    }
  } else {
    const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(fallbackSeed)));
    keyBytes = new Uint8Array(digest);
  }

  const key = await crypto.subtle.importKey('raw', toArrayBuffer(keyBytes), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
  return { key, configured };
}

export async function isVaultKeyConfigured(rawKey?: string): Promise<boolean> {
  return Boolean((rawKey || '').trim());
}

export async function encryptSecret(plaintext: string, rawKey?: string, fallbackSeed?: string): Promise<string> {
  if (!plaintext) return '';
  const { key } = await resolveVaultCryptoKey(rawKey, fallbackSeed);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(encoder.encode(plaintext))
  );

  const combined = new Uint8Array(encryptedBuf);
  const ciphertext = combined.slice(0, combined.length - 16);
  const authTag = combined.slice(combined.length - 16);

  return `v1:${bytesToHex(iv)}:${bytesToHex(authTag)}:${bytesToHex(ciphertext)}`;
}

export async function decryptSecret(payload: string, rawKey?: string, fallbackSeed?: string): Promise<string> {
  if (!payload) return '';
  if (!payload.startsWith('v1:')) return '';

  const parts = payload.split(':');
  if (parts.length !== 4) {
    throw new Error('Malformed encrypted payload');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const iv = hexToBytes(ivHex);
  const tag = hexToBytes(tagHex);
  const data = hexToBytes(dataHex);

  const combined = new Uint8Array(data.length + tag.length);
  combined.set(data, 0);
  combined.set(tag, data.length);

  const { key } = await resolveVaultCryptoKey(rawKey, fallbackSeed);
  const decryptedBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), tagLength: 128 },
    key,
    toArrayBuffer(combined)
  );
  return decoder.decode(decryptedBuf);
}

export async function signJwt(
  payload: Record<string, unknown>,
  secret: string,
  expiresInSeconds: number
): Promise<string> {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + expiresInSeconds };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${header}.${body}`;

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', hmacKey, toArrayBuffer(encoder.encode(signingInput)));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyJwt<T = Record<string, any>>(token: string, secret: string): Promise<T> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');
  const [header, body, sig] = parts;
  const signingInput = `${header}.${body}`;

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const ok = await crypto.subtle.verify(
    'HMAC',
    hmacKey,
    toArrayBuffer(base64UrlDecode(sig)),
    toArrayBuffer(encoder.encode(signingInput))
  );
  if (!ok) throw new Error('Invalid token signature');

  const decoded = JSON.parse(decoder.decode(base64UrlDecode(body)));
  if (typeof decoded.exp === 'number' && decoded.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expired');
  }
  return decoded as T;
}

function randomIndex(max: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let val = 0;
  do {
    crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= limit);
  return val % max;
}

export function generateStrongPassword(length = 20): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    upper[randomIndex(upper.length)],
    lower[randomIndex(lower.length)],
    digits[randomIndex(digits.length)],
    symbols[randomIndex(symbols.length)],
  ];
  for (let i = chars.length; i < length; i++) {
    chars.push(all[randomIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function sanitizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export { bytesToBase64, base64ToBytes };
