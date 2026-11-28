export type UserRole = 'Super Admin' | 'Admin' | 'Employee';

export interface User {
  _id: string;
  fullName: string;
  email: string;
  role: UserRole;
  permissions: string[];
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  twoFactorEnabled: boolean;
  hasMasterPassword?: boolean;
  vaultAutoLockMinutes?: number;
  themePreference?: 'light' | 'dark';
  languagePreference?: 'en' | 'so';
  lastLoginAt?: string | null;
  isActive: boolean;
}

export type SystemStatus =
  | 'Planning'
  | 'Development'
  | 'Testing'
  | 'Ready for Delivery'
  | 'Live'
  | 'Handed Over'
  | 'Maintenance'
  | 'Archived';

export interface SystemItem {
  _id: string;
  projectCode: string;
  name: string;
  logoUrl?: string;
  screenshotUrl?: string;
  description: string;
  summarySo?: string;
  category: string;
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  startDate?: string;
  expectedCompletionDate?: string;
  actualCompletionDate?: string;
  status: SystemStatus;
  isPublic: boolean;
  projectValue?: number;
  currency?: 'USD' | 'SOS';
  website?: {
    websiteUrl?: string;
    domainName?: string;
    frontendUrl?: string;
    backendUrl?: string;
    apiBaseUrl?: string;
    sslStatus?: string;
    websiteStatus?: string;
    deploymentDate?: string;
  };
  development?: {
    programmingLanguage?: string;
    frontendFramework?: string;
    backendFramework?: string;
    databaseTechnology?: string;
    githubRepoUrl?: string;
    githubBranch?: string;
    version?: string;
    developerNotes?: string;
    technologies?: string[];
  };
  hostingSummary?: {
    provider?: string;
    serviceName?: string;
    dashboardUrl?: string;
    deploymentUrl?: string;
    region?: string;
    cost?: number;
    billingDate?: string;
    status?: string;
  };
  databaseSummary?: {
    name?: string;
    provider?: string;
    type?: string;
    host?: string;
    username?: string;
    hasPassword?: boolean;
    hasConnectionString?: boolean;
    backupFrequency?: string;
    lastBackupDate?: string;
    notes?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicProject {
  _id: string;
  projectCode: string;
  name: string;
  logoUrl?: string;
  screenshotUrl?: string;
  description: string;
  summarySo?: string;
  category: string;
  completionDate?: string;
  status: SystemStatus;
  websiteUrl?: string;
  technologies: string[];
}

export interface ClientItem {
  _id: string;
  clientName: string;
  companyName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  country?: string;
  clientType: 'Enterprise' | 'SME' | 'Government' | 'Startup' | 'Individual';
  registrationDate?: string;
  notes?: string;
  stats?: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    handedOverProjects: number;
    totalValue: number;
    amountPaid: number;
    remainingBalance: number;
  };
}

export interface CredentialItem {
  _id: string;
  title: string;
  systemId?: string;
  systemName?: string;
  category: string;
  serviceProvider?: string;
  loginUrl?: string;
  username?: string;
  email?: string;
  hasPassword: boolean;
  hasApiKey: boolean;
  hasSecretKey: boolean;
  notes?: string;
  expirationDate?: string;
  ownerName?: string;
  handoverStatus: 'Under LOOL Control' | 'Scheduled' | 'Transferred';
  history?: Array<{ changedAt: string; changedBy: string; summary: string }>;
  createdAt?: string;
  updatedAt?: string;
}

export interface DomainItem {
  _id: string;
  domainName: string;
  systemId?: string;
  systemName?: string;
  registrar: string;
  registrarUrl?: string;
  purchaseDate?: string;
  expirationDate: string;
  renewalCost: number;
  dnsProvider?: string;
  nameservers?: string[];
  sslStatus: 'Active' | 'Expiring Soon' | 'Expired' | 'Pending';
  sslExpirationDate?: string;
  autoRenewal: boolean;
  notes?: string;
}

export interface HostingItem {
  _id: string;
  provider: 'Render' | 'Vercel' | 'Netlify' | 'Railway' | 'DigitalOcean' | 'AWS' | 'Other';
  serviceName: string;
  systemId?: string;
  systemName?: string;
  dashboardUrl?: string;
  deploymentUrl?: string;
  serviceType?: string;
  region?: string;
  monthlyCost: number;
  billingDate?: string;
  status: 'Active' | 'Suspended' | 'Maintenance' | 'Decommissioned';
  notes?: string;
}

export interface DatabaseItem {
  _id: string;
  databaseName: string;
  databaseType: 'MongoDB' | 'PostgreSQL' | 'MySQL' | 'SQLite' | 'Other';
  provider: string;
  systemId?: string;
  systemName?: string;
  host?: string;
  port?: string;
  username?: string;
  hasPassword?: boolean;
  hasConnectionString?: boolean;
  backupFrequency?: string;
  lastBackupDate?: string;
  backupLocation?: string;
  status: 'Healthy' | 'Backup Due' | 'Maintenance' | 'Archived';
  notes?: string;
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Review' | 'Completed';

export interface TaskItem {
  _id: string;
  title: string;
  description?: string;
  systemId?: string;
  systemName?: string;
  assignedToId?: string;
  assignedToName?: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  startDate?: string;
  deadline?: string;
  status: TaskStatus;
}

export interface HandoverItem {
  _id: string;
  systemId: string;
  systemName: string;
  clientId?: string;
  clientName: string;
  handoverDate?: string;
  deliveryDate?: string;
  websiteUrl?: string;
  domainInfo?: string;
  hostingInfo?: string;
  databaseOwnership?: string;
  githubRepo?: string;
  documentationRef?: string;
  responsibleEmployee?: string;
  notes?: string;
  status: 'Not Started' | 'In Progress' | 'Ready for Handover' | 'Handed Over' | 'Confirmed by Client';
  checklist: {
    websiteTested: boolean;
    adminLoginTested: boolean;
    domainOwnershipConfirmed: boolean;
    hostingAccessTransferred: boolean;
    databaseAccessTransferred: boolean;
    sourceCodeDelivered: boolean;
    documentationDelivered: boolean;
    backupCompleted: boolean;
    clientConfirmationReceived: boolean;
  };
  history?: Array<{ date: string; actor: string; action: string }>;
}

export interface DocumentItem {
  _id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  systemId?: string;
  systemName?: string;
  clientId?: string;
  clientName?: string;
  uploadedBy?: string;
  contentPreview?: string;
  createdAt?: string;
}

export interface PaymentItem {
  _id: string;
  receiptNumber: string;
  clientId: string;
  clientName: string;
  systemId?: string;
  systemName?: string;
  projectPrice: number;
  amountPaid: number;
  remainingBalance: number;
  currency: 'USD' | 'SOS';
  paymentDate: string;
  paymentMethod: string;
  notes?: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  relatedLink?: string;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityItem {
  _id: string;
  actorName: string;
  action: string;
  module: string;
  entityName?: string;
  details?: string;
  sensitive?: boolean;
  createdAt: string;
}

export interface BackupItem {
  _id: string;
  backupName: string;
  backupType: 'Manual' | 'Scheduled';
  storageLocation: string;
  encrypted: boolean;
  verified: boolean;
  checksumSha256: string;
  sizeBytes: number;
  collectionsCount: number;
  recordsCount: number;
  status: string;
  createdBy: string;
  createdAt: string;
}
