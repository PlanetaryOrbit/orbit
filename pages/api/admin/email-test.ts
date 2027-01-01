import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { getEmailConfig, isEmailConfigured, sendEmail } from '@/utils/email';
import { workspaceNamesForUser } from '@/utils/emailEvents';
import { checkRateLimit, sendRateLimitExceeded } from '@/utils/rateLimit';
import type { NextApiResponse } from 'next';

type Body = { to?: string };

export default withAuth(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!req.auth.userId) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }

  const user = await prisma.user.findUnique({
    where: { userid: BigInt(req.auth.userId) },
    select: { isOwner: true, email: true, emailVerified: true },
  });

  if (!user?.isOwner) {
    return res.status(403).json({ success: false, error: 'Owner privileges required' });
  }

  if (!validateCsrf(req, res)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }

  if (!(await checkRateLimit(req, 'email-test', 5, 60_000))) {
    return sendRateLimitExceeded(res);
  }

  const body = (req.body ?? {}) as Body;
  const requested = typeof body.to === 'string' ? body.to.trim() : '';
  const to = requested || (user.emailVerified ? user.email : null);

  if (!to) {
    return res.status(400).json({
      success: false,
      error: 'Enter a destination address, or verify an email on your own account first.',
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return res.status(400).json({ success: false, error: 'That address does not look valid' });
  }

  const config = await getEmailConfig();

  if (!isEmailConfigured(config)) {
    return res.status(400).json({
      success: false,
      error:
        'Email is not configured yet. Choose a provider, fill in the credentials and save before testing.',
    });
  }

  try {
    const id = await sendEmail({
      to,
      workspaceName: await workspaceNamesForUser(req.auth.userId),
      subject: 'Orbit test email',
      title: 'Email is working',
      mainText:
        'This message confirms your instance can send mail through the configured provider.',
      items: [
        { label: 'Provider', value: config.provider },
        { label: 'Sender', value: config.from ?? 'unknown' },
        { label: 'Sent', value: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC' },
      ],
    });

    return res.json({ success: true, provider: config.provider, id });
  } catch (error) {
    console.error('[email] test send failed:', error);
    return res.status(502).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send test email',
    });
  }
}
