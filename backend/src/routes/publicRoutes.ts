import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { db, isMongoConnected } from '../db/repository.ts';
import { contactLimiter } from '../middleware/auth.ts';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    status: 'healthy',
    service: 'LOOL TECHNOLOGY CENTER API',
    databaseMode: isMongoConnected() ? 'mongodb-atlas' : 'local-persistent',
    timestamp: new Date().toISOString(),
  });
});

router.get('/public/portfolio', async (_req: Request, res: Response) => {
  try {
    const publicSystems = await db.find('systems', { isPublic: true }, { sort: { createdAt: -1 } });
    // Strict public projection: NEVER expose client contact, database hosts, credentials, or internal notes
    const sanitized = publicSystems
      .filter((s) => s.status !== 'Archived')
      .map((s) => ({
        _id: s._id,
        projectCode: s.projectCode,
        name: s.name,
        logoUrl: s.logoUrl || '',
        screenshotUrl: s.screenshotUrl || '',
        description: s.description || '',
        summarySo: s.summarySo || '',
        category: s.category,
        completionDate: s.actualCompletionDate || s.expectedCompletionDate || '',
        status: s.status,
        websiteUrl: s.website?.websiteUrl || '',
        technologies: Array.isArray(s.development?.technologies) ? s.development.technologies : [],
      }));

    res.json({ success: true, data: sanitized });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load public portfolio' });
  }
});

router.get('/public/stats', async (_req: Request, res: Response) => {
  try {
    const [systems, clients] = await Promise.all([
      db.find('systems'),
      db.find('clients'),
    ]);
    const activeOrLive = systems.filter((s) => ['Live', 'Handed Over', 'Maintenance'].includes(s.status)).length;
    const publicCount = systems.filter((s) => s.isPublic).length;

    res.json({
      success: true,
      data: {
        totalSystems: systems.length,
        liveSystems: activeOrLive,
        publicShowcaseCount: publicCount,
        clientOrganizations: Math.max(clients.length, publicCount),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load statistics' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(40).optional().default(''),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(4000),
  websiteHoneypot: z.string().optional().default(''),
});

router.post('/public/contact', contactLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Please complete all required contact fields accurately.' });
      return;
    }

    // Spam honeypot check: silent success without storing spam
    if (parsed.data.websiteHoneypot && parsed.data.websiteHoneypot.trim().length > 0) {
      res.status(201).json({ success: true, message: 'Message received.' });
      return;
    }

    const saved = await db.create('contact_messages', {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: 'New',
    });

    await db.create('notifications', {
      type: 'Client Message',
      title: `New inquiry: ${parsed.data.subject}`,
      message: `${parsed.data.name} (${parsed.data.email}) sent a message.`,
      severity: 'info',
      relatedLink: '/admin/notifications',
      isRead: false,
    });

    res.status(201).json({ success: true, data: { _id: saved._id }, message: 'Message submitted successfully.' });
  } catch {
    res.status(500).json({ success: false, error: 'Unable to submit message at this time.' });
  }
});

export default router;
