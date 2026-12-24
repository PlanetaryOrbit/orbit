import {
  authenticatePublicApplicationApi,
  rateLimitPublic,
  serializeBigInts,
} from '@/utils/applications';
import prisma from '@/utils/database';
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  if (Number.isNaN(workspaceGroupId))
    return res.status(400).json({ success: false, error: 'Invalid workspace' });
  if (!(await rateLimitPublic(req, res, `public-app-positions:${workspaceGroupId}`, 60, 60 * 1000)))
    return;
  const auth = await authenticatePublicApplicationApi(req, res, workspaceGroupId);
  if (!auth) return;

  const now = new Date();
  const positions = await (prisma as any).applicationPosition.findMany({
    where: {
      workspaceGroupId,
      status: 'open',
      OR: [{ closeDate: null }, { closeDate: { gt: now } }],
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      requirements: true,
      department: true,
      minGroupRank: true,
      minAccountAgeDays: true,
      cooldownDays: true,
      maxOpenApplications: true,
      closeDate: true,
      createdAt: true,
      _count: { select: { questions: true } },
    },
  });
  return res.status(200).json({ success: true, positions: serializeBigInts(positions) });
}
