import crypto from 'node:crypto';

import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { getEmailConfig, isEmailConfigured } from '@/utils/email';
import { sendEmailVerificationCode, sendWelcomeEmail } from '@/utils/emailEvents';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import type { NextApiResponse } from 'next';

const CODE_TTL_MS = 15 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return EMAIL_RE.test(email) && email.length <= 254 ? email : null;
}

export default withAuth(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  const userId = req.auth.userId;
  if (!userId) return res.status(401).json({ success: false, error: 'Not authenticated' });

  if (req.method === 'GET') {
    const [user, pending] = await Promise.all([
      prisma.user.findUnique({
        where: { userid: userId },
        select: { email: true, emailVerified: true },
      }),
      prisma.emailVerification.findFirst({
        where: { userId, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { email: true, createdAt: true },
      }),
    ]);

    return res.json({
      success: true,
      email: user?.email ?? null,
      verified: Boolean(user?.emailVerified),
      pendingEmail: pending?.email ?? null,
    });
  }

  if (!validateCsrf(req, res)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }

  if (req.method === 'POST') {
    if (!(await checkRateLimit(req, 'email-set', 5, 15 * 60_000))) {
      return sendRateLimitExceeded(res);
    }

    const email = normalizeEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({ success: false, error: 'Enter a valid email address' });
    }

    // In development the console provider prints the code; production needs a real one.
    if (process.env.NODE_ENV === 'production') {
      const config = await getEmailConfig();
      if (!isEmailConfigured(config)) {
        return res.status(503).json({
          success: false,
          error: 'Email delivery is not configured on this instance yet.',
        });
      }
    }

    const taken = await prisma.user.findFirst({
      where: { email, NOT: { userid: userId } },
      select: { userid: true },
    });

    if (taken) {
      return res.status(409).json({ success: false, error: 'That email is already in use' });
    }

    const user = await prisma.user.findUnique({
      where: { userid: userId },
      select: { username: true },
    });

    const code = crypto.randomInt(100_000, 1_000_000).toString();

    await prisma.$transaction([
      prisma.emailVerification.deleteMany({ where: { userId } }),
      prisma.emailVerification.create({
        data: {
          userId,
          email,
          code: hashCode(code),
          expiresAt: new Date(Date.now() + CODE_TTL_MS),
        },
      }),
    ]);

    await sendEmailVerificationCode(userId, email, user?.username || 'there', code);

    return res.json({ success: true, pendingEmail: email });
  }

  if (req.method === 'PUT') {
    if (!(await checkRateLimit(req, 'email-verify', 10, 15 * 60_000))) {
      return sendRateLimitExceeded(res);
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: 'Enter the 6-digit code' });
    }

    const pending = await prisma.emailVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!pending || pending.expiresAt.getTime() < Date.now()) {
      return res
        .status(400)
        .json({ success: false, error: 'That code expired. Request a new one.' });
    }

    if (pending.code !== hashCode(code)) {
      return res.status(400).json({ success: false, error: 'That code is not correct' });
    }

    const taken = await prisma.user.findFirst({
      where: { email: pending.email, NOT: { userid: userId } },
      select: { userid: true },
    });

    if (taken) {
      return res.status(409).json({ success: false, error: 'That email is already in use' });
    }

    const before = await prisma.user.findUnique({
      where: { userid: userId },
      select: { emailVerified: true },
    });

    await prisma.$transaction([
      prisma.user.update({
        where: { userid: userId },
        data: { email: pending.email, emailVerified: new Date() },
      }),
      prisma.emailVerification.deleteMany({ where: { userId } }),
    ]);

    if (!before?.emailVerified) {
      await sendWelcomeEmail(userId);
    }

    return res.json({ success: true, email: pending.email });
  }

  if (req.method === 'DELETE') {
    await prisma.$transaction([
      prisma.emailVerification.deleteMany({ where: { userId } }),
      prisma.user.update({
        where: { userid: userId },
        data: { email: null, emailVerified: null },
      }),
    ]);

    return res.json({ success: true });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
