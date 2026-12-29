import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
import type { NextApiResponse } from 'next';

export default withAuth(async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  const workspaceGroupId = parseInt(req.query.id as string, 10);
  if (!workspaceGroupId)
    return res.status(400).json({ success: false, error: 'Invalid workspace id' });
  const userid = req.auth.userId ? Number(req.auth.userId) : null;
  if (!userid) return res.status(401).json({ success: false, error: 'Not logged in' });

  if (req.method === 'GET') {
    const member = await prisma.workspaceMember.findUnique({
      where: { workspaceGroupId_userId: { workspaceGroupId, userId: userid } },
      select: { birthdayDay: true, birthdayMonth: true },
    });
    return res.json({
      success: true,
      birthdayDay: member?.birthdayDay ?? null,
      birthdayMonth: member?.birthdayMonth ?? null,
    });
  }

  if (req.method === 'POST') {
    const { day, month, timezone } = req.body || {};
    if (
      (day !== 0 && (typeof day !== 'number' || day < 1 || day > 31)) ||
      (month !== 0 && (typeof month !== 'number' || month < 1 || month > 12))
    ) {
      return res.status(400).json({ success: false, error: 'Invalid day or month' });
    }

    const key = { workspaceGroupId_userId: { workspaceGroupId, userId: userid } };
    const membership = await prisma.workspaceMember.findUnique({
      where: key,
      select: { userId: true },
    });
    if (!membership) {
      return res.status(403).json({ success: false, error: 'Not a workspace member' });
    }

    await prisma.workspaceMember.update({
      where: key,
      data: {
        birthdayDay: day,
        birthdayMonth: month,
        ...(timezone && { timezone }),
      },
    });
    return res.json({ success: true });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
});
