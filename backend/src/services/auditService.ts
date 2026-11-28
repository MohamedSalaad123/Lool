import { db } from '../db/repository.ts';

interface AuditInput {
  actorId?: string;
  actorName?: string;
  action: string;
  module: string;
  entityId?: string;
  entityName?: string;
  details?: string;
  ipAddress?: string;
  sensitive?: boolean;
}

export async function logActivity(input: AuditInput): Promise<void> {
  try {
    await db.create('activities', {
      actorId: input.actorId || '',
      actorName: input.actorName || 'System',
      action: input.action,
      module: input.module,
      entityId: input.entityId || '',
      entityName: input.entityName || '',
      details: input.details || '',
      ipAddress: input.ipAddress || '',
      sensitive: Boolean(input.sensitive),
    });
  } catch (err) {
    console.error('Audit logging error:', err);
  }
}

export async function syncAutomatedReminders(): Promise<void> {
  try {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const existingNotifications = await db.find('notifications');
    const existingKeys = new Set(existingNotifications.map((n) => `${n.type}:${n.title}`));

    const addIfNew = async (payload: {
      type: string;
      title: string;
      message: string;
      severity: 'info' | 'warning' | 'critical';
      relatedLink: string;
    }) => {
      const key = `${payload.type}:${payload.title}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        await db.create('notifications', { ...payload, isRead: false });
      }
    };

    // Check expiring domains & SSL
    const domains = await db.find('domains');
    for (const d of domains) {
      if (d.expirationDate) {
        const exp = new Date(d.expirationDate);
        if (!Number.isNaN(exp.getTime()) && exp <= in30Days) {
          await addIfNew({
            type: 'Domain Expiration',
            title: `Domain expiring: ${d.domainName}`,
            message: `${d.domainName} expires on ${d.expirationDate} (${d.registrar}).`,
            severity: exp <= now ? 'critical' : 'warning',
            relatedLink: '/admin/domains',
          });
        }
      }
      if (d.sslStatus === 'Expiring Soon' || d.sslStatus === 'Expired') {
        await addIfNew({
          type: 'SSL Expiration',
          title: `SSL attention: ${d.domainName}`,
          message: `SSL certificate status is ${d.sslStatus} for ${d.domainName}.`,
          severity: d.sslStatus === 'Expired' ? 'critical' : 'warning',
          relatedLink: '/admin/domains',
        });
      }
    }

    // Check overdue tasks
    const tasks = await db.find('tasks');
    for (const t of tasks) {
      if (t.status !== 'Completed' && t.deadline) {
        const dl = new Date(t.deadline);
        if (!Number.isNaN(dl.getTime()) && dl < now) {
          await addIfNew({
            type: 'Overdue Task',
            title: `Overdue task: ${t.title}`,
            message: `Deadline ${t.deadline} passed for ${t.systemName || 'project task'}.`,
            severity: 'critical',
            relatedLink: '/admin/tasks',
          });
        }
      }
    }

    // Check expiring credentials
    const credentials = await db.find('credentials');
    for (const c of credentials) {
      if (c.expirationDate) {
        const exp = new Date(c.expirationDate);
        if (!Number.isNaN(exp.getTime()) && exp <= in30Days) {
          await addIfNew({
            type: 'Credential Expiration',
            title: `Credential rotation due: ${c.title}`,
            message: `Vault credential "${c.title}" expires on ${c.expirationDate}.`,
            severity: exp <= now ? 'critical' : 'warning',
            relatedLink: '/admin/vault',
          });
        }
      }
    }

    // Check pending handovers
    const handovers = await db.find('handovers');
    for (const h of handovers) {
      if (h.status === 'Ready for Handover') {
        await addIfNew({
          type: 'Pending Handover',
          title: `Ready for handover: ${h.systemName}`,
          message: `${h.systemName} is marked Ready for Handover to ${h.clientName}.`,
          severity: 'info',
          relatedLink: '/admin/handovers',
        });
      }
    }
  } catch (err) {
    console.error('Reminder sync error:', err);
  }
}
