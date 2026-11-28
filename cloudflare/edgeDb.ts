import { hashPassword, randomHex } from './edgeCrypto.ts';
import type { EdgeEnv } from './edgeTypes.ts';

export type CollectionName =
  | 'users'
  | 'clients'
  | 'systems'
  | 'credentials'
  | 'domains'
  | 'hosting_services'
  | 'databases'
  | 'tasks'
  | 'projects'
  | 'documents'
  | 'handovers'
  | 'notifications'
  | 'activities'
  | 'contact_messages'
  | 'payments'
  | 'settings'
  | 'backup_records'
  | 'sessions';

export const COLLECTIONS: CollectionName[] = [
  'users',
  'clients',
  'systems',
  'credentials',
  'domains',
  'hosting_services',
  'databases',
  'tasks',
  'projects',
  'documents',
  'handovers',
  'notifications',
  'activities',
  'contact_messages',
  'payments',
  'settings',
  'backup_records',
  'sessions',
];

export type PlainDoc = Record<string, any> & { _id: string; createdAt?: string; updatedAt?: string };

const memoryFallbackStore: Record<string, PlainDoc[]> = {};
for (const c of COLLECTIONS) {
  memoryFallbackStore[c] = [];
}

function matchesFilter(doc: PlainDoc, filter: Record<string, any>): boolean {
  for (const [key, val] of Object.entries(filter)) {
    if (val === undefined) continue;
    if (key === '$or' && Array.isArray(val)) {
      if (!val.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const docVal = doc[key];
    if (val && typeof val === 'object' && !(val instanceof Date)) {
      if ('$regex' in val) {
        const re = new RegExp(val.$regex, val.$options || 'i');
        if (!re.test(String(docVal ?? ''))) return false;
        continue;
      }
      if ('$ne' in val) {
        if (docVal === val.$ne) return false;
        continue;
      }
      if ('$in' in val && Array.isArray(val.$in)) {
        if (!val.$in.includes(docVal)) return false;
        continue;
      }
    }
    if (String(docVal ?? '') !== String(val ?? '')) return false;
  }
  return true;
}

function applyQueryOptions(
  docs: PlainDoc[],
  filter: Record<string, any> = {},
  options: { sort?: Record<string, 1 | -1>; limit?: number } = {}
): PlainDoc[] {
  let rows = docs.filter((doc) => matchesFilter(doc, filter));
  if (options.sort) {
    const entries = Object.entries(options.sort);
    rows = [...rows].sort((a, b) => {
      for (const [field, dir] of entries) {
        const av = a[field] ?? '';
        const bv = b[field] ?? '';
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
      }
      return 0;
    });
  }
  if (options.limit && options.limit > 0) {
    rows = rows.slice(0, options.limit);
  }
  return rows.map((r) => structuredClone(r));
}

let d1Initialized = false;
let seededThisIsolate = false;

async function ensureD1Schema(env: EdgeEnv): Promise<void> {
  if (!env.DB || d1Initialized) return;
  await env.DB.exec(
    `CREATE TABLE IF NOT EXISTS lool_documents (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS idx_lool_documents_collection_created
      ON lool_documents (collection, created_at DESC);`
  );
  d1Initialized = true;
}

export class EdgeDatabase {
  private env: EdgeEnv;

  constructor(env: EdgeEnv) {
    this.env = env;
  }

  get mode(): 'cloudflare-d1' | 'cloudflare-kv' | 'edge-memory' {
    if (this.env.DB) return 'cloudflare-d1';
    if (this.env.LOOL_KV) return 'cloudflare-kv';
    return 'edge-memory';
  }

  private async getCollectionDocs(col: CollectionName): Promise<PlainDoc[]> {
    if (this.env.DB) {
      await ensureD1Schema(this.env);
      const res = await this.env.DB.prepare(
        'SELECT data FROM lool_documents WHERE collection = ? ORDER BY created_at DESC'
      )
        .bind(col)
        .all<{ data: string }>();
      return (res.results || []).map((row) => JSON.parse(row.data) as PlainDoc);
    }

    if (this.env.LOOL_KV) {
      const stored = await this.env.LOOL_KV.get(`col:${col}`, 'json');
      return Array.isArray(stored) ? stored : [];
    }

    return memoryFallbackStore[col] || [];
  }

  private async saveKvCollection(col: CollectionName, docs: PlainDoc[]): Promise<void> {
    if (this.env.LOOL_KV) {
      await this.env.LOOL_KV.put(`col:${col}`, JSON.stringify(docs));
    } else {
      memoryFallbackStore[col] = docs;
    }
  }

  async find(
    col: CollectionName,
    filter: Record<string, any> = {},
    options: { sort?: Record<string, 1 | -1>; limit?: number } = {}
  ): Promise<PlainDoc[]> {
    const docs = await this.getCollectionDocs(col);
    return applyQueryOptions(docs, filter, options);
  }

  async findOne(col: CollectionName, filter: Record<string, any>): Promise<PlainDoc | null> {
    const docs = await this.getCollectionDocs(col);
    const found = docs.find((doc) => matchesFilter(doc, filter));
    return found ? structuredClone(found) : null;
  }

  async findById(col: CollectionName, id: string): Promise<PlainDoc | null> {
    if (this.env.DB) {
      await ensureD1Schema(this.env);
      const row = await this.env.DB.prepare(
        'SELECT data FROM lool_documents WHERE collection = ? AND id = ? LIMIT 1'
      )
        .bind(col, String(id))
        .first<{ data: string }>();
      return row ? (JSON.parse(row.data) as PlainDoc) : null;
    }
    const docs = await this.getCollectionDocs(col);
    const found = docs.find((doc) => String(doc._id) === String(id));
    return found ? structuredClone(found) : null;
  }

  async create(col: CollectionName, payload: Record<string, any>): Promise<PlainDoc> {
    const now = new Date().toISOString();
    const id = payload._id ? String(payload._id) : randomHex(12);
    const doc: PlainDoc = {
      ...structuredClone(payload),
      _id: id,
      createdAt: payload.createdAt || now,
      updatedAt: now,
    };

    if (this.env.DB) {
      await ensureD1Schema(this.env);
      await this.env.DB.prepare(
        'INSERT INTO lool_documents (collection, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
      )
        .bind(col, id, JSON.stringify(doc), doc.createdAt, doc.updatedAt)
        .run();
      return structuredClone(doc);
    }

    const docs = await this.getCollectionDocs(col);
    docs.push(doc);
    await this.saveKvCollection(col, docs);
    return structuredClone(doc);
  }

  async updateById(col: CollectionName, id: string, updates: Record<string, any>): Promise<PlainDoc | null> {
    const existing = await this.findById(col, id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updated: PlainDoc = {
      ...existing,
      ...structuredClone(updates),
      _id: existing._id,
      updatedAt: now,
    };

    if (this.env.DB) {
      await ensureD1Schema(this.env);
      await this.env.DB.prepare(
        'UPDATE lool_documents SET data = ?, updated_at = ? WHERE collection = ? AND id = ?'
      )
        .bind(JSON.stringify(updated), now, col, String(id))
        .run();
      return structuredClone(updated);
    }

    const docs = await this.getCollectionDocs(col);
    const idx = docs.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;
    docs[idx] = updated;
    await this.saveKvCollection(col, docs);
    return structuredClone(updated);
  }

  async deleteById(col: CollectionName, id: string): Promise<boolean> {
    if (this.env.DB) {
      await ensureD1Schema(this.env);
      await this.env.DB.prepare('DELETE FROM lool_documents WHERE collection = ? AND id = ?')
        .bind(col, String(id))
        .run();
      return true;
    }

    const docs = await this.getCollectionDocs(col);
    const next = docs.filter((d) => String(d._id) !== String(id));
    if (next.length !== docs.length) {
      await this.saveKvCollection(col, next);
      return true;
    }
    return false;
  }

  async count(col: CollectionName, filter: Record<string, any> = {}): Promise<number> {
    if (this.env.DB && Object.keys(filter).length === 0) {
      await ensureD1Schema(this.env);
      const row = await this.env.DB.prepare(
        'SELECT COUNT(*) as total FROM lool_documents WHERE collection = ?'
      )
        .bind(col)
        .first<{ total: number }>();
      return Number(row?.total || 0);
    }
    const docs = await this.getCollectionDocs(col);
    return docs.filter((doc) => matchesFilter(doc, filter)).length;
  }

  async exportAll(): Promise<Record<string, PlainDoc[]>> {
    const out: Record<string, PlainDoc[]> = {};
    for (const col of COLLECTIONS) {
      out[col] = await this.getCollectionDocs(col);
    }
    return out;
  }

  async restoreAll(snapshot: Record<string, PlainDoc[]>): Promise<void> {
    for (const col of COLLECTIONS) {
      if (col === 'users' || col === 'sessions') continue;
      const docs = Array.isArray(snapshot[col]) ? snapshot[col] : [];
      if (this.env.DB) {
        await ensureD1Schema(this.env);
        await this.env.DB.prepare('DELETE FROM lool_documents WHERE collection = ?').bind(col).run();
        for (const doc of docs) {
          const id = String(doc._id || randomHex(12));
          const created = String(doc.createdAt || new Date().toISOString());
          const updated = String(doc.updatedAt || created);
          await this.env.DB.prepare(
            'INSERT INTO lool_documents (collection, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
          )
            .bind(col, id, JSON.stringify({ ...doc, _id: id }), created, updated)
            .run();
        }
      } else {
        await this.saveKvCollection(col, docs);
      }
    }
  }
}

export async function ensureEdgeSeeded(db: EdgeDatabase, env: EdgeEnv): Promise<void> {
  if (seededThisIsolate) return;
  seededThisIsolate = true;

  try {
    const existingSettings = await db.findOne('settings', { singletonKey: 'company_settings' });
    if (!existingSettings) {
      await db.create('settings', {
        singletonKey: 'company_settings',
        companyName: 'LOOL TECHNOLOGY CENTER',
        sloganEn: 'All Your Systems. One Secure Place.',
        sloganSo: 'Dhammaan Nidaamyadaada, Hal Meel.',
        companyEmail: 'contact@looltech.so',
        companyPhone: '+252 61 500 0000',
        whatsapp: '+252 61 500 0000',
        address: 'KM4 Tech Corridor, Mogadishu',
        website: 'https://looltech.so',
        defaultCurrency: 'USD',
        timeZone: 'Africa/Mogadishu',
        dateFormat: 'YYYY-MM-DD',
        notificationPrefs: {
          domainAlerts: true,
          sslAlerts: true,
          taskReminders: true,
          backupReminders: true,
        },
      });
    }

    const adminEmail = (env.ADMIN_INITIAL_EMAIL || '').trim().toLowerCase();
    const adminPassword = (env.ADMIN_INITIAL_PASSWORD || '').trim();
    if (adminEmail && adminPassword) {
      const adminCount = await db.count('users', { role: 'Super Admin' });
      if (adminCount === 0) {
        const passwordHash = await hashPassword(adminPassword);
        await db.create('users', {
          fullName: (env.ADMIN_INITIAL_NAME || 'LOOL Founder').trim(),
          email: adminEmail,
          passwordHash,
          masterPasswordHash: '',
          role: 'Super Admin',
          permissions: ['all'],
          twoFactorEnabled: false,
          isActive: true,
          themePreference: 'light',
          languagePreference: 'en',
          vaultAutoLockMinutes: 5,
        });
      }
    }

    const systemCount = await db.count('systems');
    if (systemCount === 0) {
      const showcases = [
        {
          projectCode: 'LOOL-SYS-001',
          name: 'Banaadir Logistics WMS',
          screenshotUrl: '/src/assets/images/project_warehouse_wms_1795871027586.jpg',
          description:
            'End-to-end warehouse management system tracking stock movement, multi-branch inventory audits, barcode dispatch, and automated reorder thresholds.',
          summarySo:
            'Nidaamka maamulka bakhaarrada oo dabagala dhaqdhaqaaqa alaabta, xisaabinta laamaha badan, iyo digniinta dhammaadka kaydka.',
          category: 'Warehouse Management Systems',
          startDate: '2025-11-01',
          expectedCompletionDate: '2026-02-15',
          actualCompletionDate: '2026-02-10',
          status: 'Live',
          isPublic: true,
          website: {
            websiteUrl: 'https://wms.looltech.so',
            domainName: 'wms.looltech.so',
            sslStatus: 'Active',
            websiteStatus: 'Online',
            deploymentDate: '2026-02-10',
          },
          development: {
            programmingLanguage: 'TypeScript',
            frontendFramework: 'React + Tailwind CSS',
            backendFramework: 'Node.js + Express',
            databaseTechnology: 'MongoDB Atlas',
            version: '2.4.0',
            technologies: ['React', 'TypeScript', 'Node.js', 'MongoDB', 'Recharts'],
          },
          hostingSummary: { provider: 'Cloudflare', serviceName: 'banaadir-wms-api', region: 'global', status: 'Active' },
        },
        {
          projectCode: 'LOOL-SYS-002',
          name: 'Dalka Construction Supply ERP',
          screenshotUrl: '/src/assets/images/project_construction_erp_1795871028305.jpg',
          description:
            'Multi-depot construction materials store management platform integrating contractor credit ledgers, supplier invoices, and real-time yard stock control.',
          summarySo:
            'Nidaamka maamulka dukaamada qalabka dhismaha oo isku xira deynta qandaraaslayaasha, biilasha, iyo kaydka qalabka.',
          category: 'Construction Store Management Systems',
          startDate: '2026-01-15',
          expectedCompletionDate: '2026-04-30',
          actualCompletionDate: '2026-04-22',
          status: 'Handed Over',
          isPublic: true,
          website: {
            websiteUrl: 'https://dalka-erp.looltech.so',
            domainName: 'dalka-erp.looltech.so',
            sslStatus: 'Active',
            websiteStatus: 'Online',
            deploymentDate: '2026-04-22',
          },
          development: {
            programmingLanguage: 'TypeScript',
            frontendFramework: 'React + Vite',
            backendFramework: 'Cloudflare Workers',
            databaseTechnology: 'Cloudflare D1',
            version: '1.8.2',
            technologies: ['React', 'Vite', 'Workers', 'D1', 'PDF Reports'],
          },
          hostingSummary: { provider: 'Cloudflare', serviceName: 'dalka-erp-web', region: 'global', status: 'Active' },
        },
        {
          projectCode: 'LOOL-SYS-003',
          name: 'HornPay Operations & Client Portal',
          screenshotUrl: '/src/assets/images/project_enterprise_portal_1795871028710.jpg',
          description:
            'Enterprise service portal unifying client onboarding, automated billing schedules, audit trails, and role-based branch reporting.',
          summarySo:
            'Bogga adeegga shirkadaha oo mideeya diiwaangelinta macaamiisha, biilasha tooska ah, iyo warbixinnada laamaha.',
          category: 'Management Systems',
          startDate: '2026-05-01',
          expectedCompletionDate: '2026-08-20',
          actualCompletionDate: '2026-08-18',
          status: 'Live',
          isPublic: true,
          website: {
            websiteUrl: 'https://portal.looltech.so',
            domainName: 'portal.looltech.so',
            sslStatus: 'Active',
            websiteStatus: 'Online',
            deploymentDate: '2026-08-18',
          },
          development: {
            programmingLanguage: 'TypeScript',
            frontendFramework: 'React + Tailwind CSS',
            backendFramework: 'Bun + Edge API',
            databaseTechnology: 'MongoDB Atlas',
            version: '3.1.0',
            technologies: ['TypeScript', 'React', 'Bun', 'MongoDB', 'AES-256-GCM'],
          },
          hostingSummary: { provider: 'Cloudflare', serviceName: 'hornpay-core', region: 'global', status: 'Active' },
        },
      ];
      for (const sys of showcases) {
        await db.create('systems', sys);
      }
    }
  } catch (err) {
    console.error('Edge seeding error:', err);
  }
}
