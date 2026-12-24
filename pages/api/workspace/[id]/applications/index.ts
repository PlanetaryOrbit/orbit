import { serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'GET')
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    const workspaceGroupId = parseInt(req.query.id as string);

    const status =
      typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const positionId =
      typeof req.query.positionId === 'string' && req.query.positionId
        ? req.query.positionId
        : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const take = Math.min(100, Math.max(1, parseInt(String(req.query.take || '50'), 10) || 50));
    const cursor =
      typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;

    const where: any = { workspaceGroupId };
    if (status) where.status = status;
    if (positionId) where.positionId = positionId;
    if (q) {
      where.OR = [
        { applicantUsername: { contains: q, mode: 'insensitive' } },
        ...(/^\d+$/.test(q) ? [{ applicantRobloxId: BigInt(q) }] : []),
      ];
    }

    const apps = await (prisma as any).applicationSubmission.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        position: { select: { id: true, title: true } },
        reviewer: { select: { userid: true, username: true, picture: true } },
        _count: { select: { comments: true } },
      },
    });

    let nextCursor: string | null = null;
    if (apps.length > take) {
      const next = apps.pop();
      nextCursor = next?.id || null;
    }

    return res
      .status(200)
      .json({ success: true, applications: serializeBigInts(apps), nextCursor });
  },
  ['applications.view', 'applications.review', 'applications.manage'],
);
