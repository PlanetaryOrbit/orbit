import { computeEligibility, serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const userId = BigInt((req as any).auth.userId);

  const positions = await (prisma as any).applicationPosition.findMany({
    where: { workspaceGroupId, status: 'open' },
    orderBy: [{ createdAt: 'desc' }],
    include: { _count: { select: { questions: true } } },
  });

  // Filter out past closeDate
  const now = new Date();
  const visible = positions.filter((p: any) => !p.closeDate || new Date(p.closeDate) > now);

  const result = [] as any[];
  for (const p of visible) {
    const eligibility = await computeEligibility({
      workspaceGroupId,
      position: p,
      robloxUserId: userId,
    });
    result.push({
      ...serializeBigInts(p),
      eligibility,
    });
  }

  return res.status(200).json({ success: true, positions: result });
});
