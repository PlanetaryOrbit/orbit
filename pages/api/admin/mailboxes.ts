import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { hasMailAccess } from '@/utils/mailbox/access';
import { addressFor } from '@/utils/mailbox/address';
import { getMailboxConfig } from '@/utils/mailbox/config';
import type { NextApiResponse } from 'next';

async function requireOwner(req: AuthenticatedRequest, res: NextApiResponse) {
  const user = await prisma.user.findUnique({
    where: { userid: req.auth.userId },
    select: { isOwner: true },
  });

  if (!user?.isOwner) {
    res.status(403).json({ success: false, error: 'Unauthorized' });
    return false;
  }

  return true;
}

export default withAuth(async (req: AuthenticatedRequest, res: NextApiResponse) => {
  if (!(await requireOwner(req, res))) return;

  if (req.method === 'GET') {
    const config = await getMailboxConfig();
    if (!config) {
      return res.json({ success: true, enabled: false, mailboxes: [] });
    }

    const rawQuery = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;
    const q = typeof rawQuery === 'string' ? rawQuery.trim() : '';

    const users = await prisma.user.findMany({
      where: {
        username: {
          not: null,
          ...(q ? { contains: q, mode: 'insensitive' as const } : {}),
        },
      },
      select: {
        userid: true,
        username: true,
        picture: true,
        isOwner: true,
        mailboxSuspended: true,
      },
      orderBy: [{ mailboxSuspended: 'desc' }, { username: 'asc' }],
      take: q ? 40 : 80,
    });

    const mailboxes = [];
    for (const user of users) {
      if (!user.username) continue;
      const entitled = await hasMailAccess(user.userid, user.isOwner);
      if (!entitled && !user.mailboxSuspended) continue;

      const address = addressFor(user.username, config.domain);
      if (!address) continue;

      mailboxes.push({
        userId: String(user.userid),
        username: user.username,
        picture: user.picture,
        address,
        suspended: user.mailboxSuspended,
      });
    }

    return res.json({ success: true, enabled: true, mailboxes });
  }

  if (req.method === 'PATCH') {
    if (!validateCsrf(req, res)) {
      return res.status(403).json({ success: false, error: 'Invalid origin' });
    }

    const userIdRaw = req.body?.userId;
    const suspended = req.body?.suspended;
    if (
      (typeof userIdRaw !== 'string' && typeof userIdRaw !== 'number') ||
      typeof suspended !== 'boolean'
    ) {
      return res.status(400).json({ success: false, error: 'Invalid request' });
    }

    let userId: bigint;
    try {
      userId = BigInt(userIdRaw);
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid user id' });
    }

    if (userId === req.auth.userId && suspended) {
      return res.status(400).json({
        success: false,
        error: 'You cannot suspend your own mailbox',
      });
    }

    const target = await prisma.user.findUnique({
      where: { userid: userId },
      select: { userid: true, username: true },
    });
    if (!target?.username) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const updated = await prisma.user.update({
      where: { userid: userId },
      data: { mailboxSuspended: suspended },
      select: {
        userid: true,
        username: true,
        picture: true,
        mailboxSuspended: true,
      },
    });

    const config = await getMailboxConfig();
    const address = config ? addressFor(updated.username!, config.domain) : null;

    return res.json({
      success: true,
      mailbox: {
        userId: String(updated.userid),
        username: updated.username,
        picture: updated.picture,
        address,
        suspended: updated.mailboxSuspended,
      },
    });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
});
