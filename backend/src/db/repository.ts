import crypto from 'crypto';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import { env } from '../config/env.ts';
import { CollectionName, Models } from '../models/mongooseModels.ts';
import { hashPassword } from '../utils/crypto.ts';

type PlainDoc = Record<string, any> & { _id: string; createdAt?: string; updatedAt?: string };

const COLLECTIONS: CollectionName[] = [
  'users', 'clients', 'systems', 'credentials', 'domains', 'hosting_services',
  'databases', 'tasks', 'projects', 'documents', 'handovers', 'notifications',
  'activities', 'contact_messages', 'payments', 'settings', 'backup_records', 'sessions',
];

class LocalPersistentStore {
  private filePath: string;
  private data: Record<CollectionName, PlainDoc[]>;

  constructor() {
    if (!fs.existsSync(env.dataDir)) {
      fs.mkdirSync(env.dataDir, { recursive: true });
    }
    this.filePath = path.join(env.dataDir, 'lool-store.json');
    this.data = this.load();
  }

  private createEmpty(): Record<CollectionName, PlainDoc[]> {
    const empty = {} as Record<CollectionName, PlainDoc[]>;
    for (const col of COLLECTIONS) {
      empty[col] = [];
    }
    return empty;
  }

  private load(): Record<CollectionName, PlainDoc[]> {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const base = this.createEmpty();
        for (const col of COLLECTIONS) {
          if (Array.isArray(parsed[col])) {
            base[col] = parsed[col];
          }
        }
        return base;
      }
    } catch (err) {
      console.error('Failed to read local store, initializing clean store:', err);
    }
    return this.createEmpty();
  }

  private persist(): void {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  private matchesFilter(doc: PlainDoc, filter: Record<string, any>): boolean {
    for (const [key, val] of Object.entries(filter)) {
      if (val === undefined) continue;
      if (key === '$or' && Array.isArray(val)) {
        if (!val.some((sub) => this.matchesFilter(doc, sub))) return false;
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

  async find(col: CollectionName, filter: Record<string, any> = {}, options: { sort?: Record<string, 1 | -1>; limit?: number } = {}): Promise<PlainDoc[]> {
    let rows = this.data[col].filter((doc) => this.matchesFilter(doc, filter));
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

  async findOne(col: CollectionName, filter: Record<string, any>): Promise<PlainDoc | null> {
    const found = this.data[col].find((doc) => this.matchesFilter(doc, filter));
    return found ? structuredClone(found) : null;
  }

  async findById(col: CollectionName, id: string): Promise<PlainDoc | null> {
    const found = this.data[col].find((doc) => String(doc._id) === String(id));
    return found ? structuredClone(found) : null;
  }

  async create(col: CollectionName, payload: Record<string, any>): Promise<PlainDoc> {
    const now = new Date().toISOString();
    const doc: PlainDoc = {
      ...structuredClone(payload),
      _id: payload._id ? String(payload._id) : crypto.randomBytes(12).toString('hex'),
      createdAt: now,
      updatedAt: now,
    };
    this.data[col].push(doc);
    this.persist();
    return structuredClone(doc);
  }

  async updateById(col: CollectionName, id: string, updates: Record<string, any>): Promise<PlainDoc | null> {
    const idx = this.data[col].findIndex((doc) => String(doc._id) === String(id));
    if (idx === -1) return null;
    const updated: PlainDoc = {
      ...this.data[col][idx],
      ...structuredClone(updates),
      _id: this.data[col][idx]._id,
      updatedAt: new Date().toISOString(),
    };
    this.data[col][idx] = updated;
    this.persist();
    return structuredClone(updated);
  }

  async deleteById(col: CollectionName, id: string): Promise<boolean> {
    const before = this.data[col].length;
    this.data[col] = this.data[col].filter((doc) => String(doc._id) !== String(id));
    if (this.data[col].length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  async count(col: CollectionName, filter: Record<string, any> = {}): Promise<number> {
    return this.data[col].filter((doc) => this.matchesFilter(doc, filter)).length;
  }

  exportSnapshot(): Record<string, PlainDoc[]> {
    return structuredClone(this.data);
  }

  restoreSnapshot(snapshot: Record<string, PlainDoc[]>): void {
    const next = this.createEmpty();
    for (const col of COLLECTIONS) {
      if (Array.isArray(snapshot[col])) {
        next[col] = snapshot[col];
      }
    }
    this.data = next;
    this.persist();
  }
}

let useMongoose = false;
const localStore = new LocalPersistentStore();

export function isMongoConnected(): boolean {
  return useMongoose && mongoose.connection.readyState === 1;
}

export async function connectDatabase(): Promise<void> {
  if (env.databaseUrl) {
    try {
      await mongoose.connect(env.databaseUrl, {
        serverSelectionTimeoutMS: 8000,
      });
      useMongoose = true;
      console.log('Connected to MongoDB Atlas via Mongoose');
    } catch (err) {
      console.error('MongoDB connection failed, falling back to local persistent datastore:', err);
      useMongoose = false;
    }
  } else {
    useMongoose = false;
  }

  await seedInitialDefaults();
}

export const db = {
  async find(col: CollectionName, filter: Record<string, any> = {}, options: { sort?: Record<string, 1 | -1>; limit?: number } = {}): Promise<PlainDoc[]> {
    if (isMongoConnected()) {
      const model = Models[col] as mongoose.Model<any>;
      let query = model.find(filter);
      if (options.sort) query = query.sort(options.sort);
      if (options.limit) query = query.limit(options.limit);
      const docs = await query.lean();
      return docs.map((d: any) => ({ ...d, _id: String(d._id) }));
    }
    return localStore.find(col, filter, options);
  },

  async findOne(col: CollectionName, filter: Record<string, any>): Promise<PlainDoc | null> {
    if (isMongoConnected()) {
      const model = Models[col] as mongoose.Model<any>;
      const doc = await model.findOne(filter).lean();
      return doc ? { ...(doc as any), _id: String((doc as any)._id) } : null;
    }
    return localStore.findOne(col, filter);
  },

  async findById(col: CollectionName, id: string): Promise<PlainDoc | null> {
    if (isMongoConnected()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const model = Models[col] as mongoose.Model<any>;
      const doc = await model.findById(id).lean();
      return doc ? { ...(doc as any), _id: String((doc as any)._id) } : null;
    }
    return localStore.findById(col, id);
  },

  async create(col: CollectionName, payload: Record<string, any>): Promise<PlainDoc> {
    if (isMongoConnected()) {
      const model = Models[col] as mongoose.Model<any>;
      const created = await model.create(payload);
      const obj = created.toObject();
      return { ...obj, _id: String(obj._id) };
    }
    return localStore.create(col, payload);
  },

  async updateById(col: CollectionName, id: string, updates: Record<string, any>): Promise<PlainDoc | null> {
    if (isMongoConnected()) {
      if (!mongoose.isValidObjectId(id)) return null;
      const model = Models[col] as mongoose.Model<any>;
      const updated = await model.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true }).lean();
      return updated ? { ...(updated as any), _id: String((updated as any)._id) } : null;
    }
    return localStore.updateById(col, id, updates);
  },

  async deleteById(col: CollectionName, id: string): Promise<boolean> {
    if (isMongoConnected()) {
      if (!mongoose.isValidObjectId(id)) return false;
      const model = Models[col] as mongoose.Model<any>;
      const res = await model.findByIdAndDelete(id);
      return Boolean(res);
    }
    return localStore.deleteById(col, id);
  },

  async count(col: CollectionName, filter: Record<string, any> = {}): Promise<number> {
    if (isMongoConnected()) {
      const model = Models[col] as mongoose.Model<any>;
      return model.countDocuments(filter);
    }
    return localStore.count(col, filter);
  },

  async exportAll(): Promise<Record<string, PlainDoc[]>> {
    if (isMongoConnected()) {
      const out: Record<string, PlainDoc[]> = {};
      for (const col of COLLECTIONS) {
        out[col] = await db.find(col);
      }
      return out;
    }
    return localStore.exportSnapshot();
  },

  async restoreAll(snapshot: Record<string, PlainDoc[]>): Promise<void> {
    if (isMongoConnected()) {
      for (const col of COLLECTIONS) {
        if (col === 'users' || col === 'sessions') continue; // preserve active auth sessions on restore
        const model = Models[col] as mongoose.Model<any>;
        await model.deleteMany({});
        const docs = Array.isArray(snapshot[col]) ? snapshot[col] : [];
        if (docs.length > 0) {
          await model.insertMany(docs, { ordered: false });
        }
      }
      return;
    }
    localStore.restoreSnapshot(snapshot);
  },
};

async function seedInitialDefaults(): Promise<void> {
  // 1. Seed Company Settings singleton if absent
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

  // 2. If ADMIN_INITIAL_EMAIL and ADMIN_INITIAL_PASSWORD are set via env secrets, create Super Admin if none exists
  if (env.adminInitialEmail && env.adminInitialPassword) {
    const adminCount = await db.count('users', { role: 'Super Admin' });
    if (adminCount === 0) {
      const passwordHash = await hashPassword(env.adminInitialPassword);
      await db.create('users', {
        fullName: env.adminInitialName,
        email: env.adminInitialEmail,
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

  // 3. Seed 3 non-confidential public showcase projects ONLY when systems collection is completely empty
  const systemCount = await db.count('systems');
  if (systemCount === 0) {
    const publicShowcases = [
      {
        projectCode: 'LOOL-SYS-001',
        name: 'Banaadir Logistics WMS',
        screenshotUrl: '/src/assets/images/project_warehouse_wms_1795871027586.jpg',
        description: 'End-to-end warehouse management system tracking stock movement, multi-branch inventory audits, barcode dispatch, and automated reorder thresholds.',
        summarySo: 'Nidaamka maamulka bakhaarrada oo dabagala dhaqdhaqaaqa alaabta, xisaabinta laamaha badan, iyo digniinta dhammaadka kaydka.',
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
        hostingSummary: { provider: 'Render', serviceName: 'banaadir-wms-api', region: 'eu-central', status: 'Active' },
      },
      {
        projectCode: 'LOOL-SYS-002',
        name: 'Dalka Construction Supply ERP',
        screenshotUrl: '/src/assets/images/project_construction_erp_1795871028305.jpg',
        description: 'Multi-depot construction materials store management platform integrating contractor credit ledgers, supplier invoices, and real-time yard stock control.',
        summarySo: 'Nidaamka maamulka dukaamada qalabka dhismaha oo isku xira deynta qandaraaslayaasha, biilasha, iyo kaydka qalabka.',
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
          backendFramework: 'Express REST API',
          databaseTechnology: 'MongoDB Atlas',
          version: '1.8.2',
          technologies: ['React', 'Vite', 'Express', 'MongoDB', 'PDF Reports'],
        },
        hostingSummary: { provider: 'Vercel', serviceName: 'dalka-erp-web', region: 'global', status: 'Active' },
      },
      {
        projectCode: 'LOOL-SYS-003',
        name: 'HornPay Operations & Client Portal',
        screenshotUrl: '/src/assets/images/project_enterprise_portal_1795871028710.jpg',
        description: 'Enterprise service portal unifying client onboarding, automated billing schedules, audit trails, and role-based branch reporting.',
        summarySo: 'Bogga adeegga shirkadaha oo mideeya diiwaangelinta macaamiisha, biilasha tooska ah, iyo warbixinnada laamaha.',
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
          backendFramework: 'Node.js + Express',
          databaseTechnology: 'MongoDB Atlas',
          version: '3.1.0',
          technologies: ['TypeScript', 'React', 'Node.js', 'MongoDB', 'AES-256-GCM'],
        },
        hostingSummary: { provider: 'DigitalOcean', serviceName: 'hornpay-core', region: 'fra1', status: 'Active' },
      },
    ];

    for (const sys of publicShowcases) {
      await db.create('systems', sys);
    }
  }
}
