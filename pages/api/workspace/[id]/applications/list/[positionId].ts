import { computeEligibility, serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const positionId = String(req.query.positionId || '');
  const userId = BigInt((req as any).auth.userId);

  const position = await (prisma as any).applicationPosition.findFirst({
    where: { id: positionId, workspaceGroupId },
    include: { questions: { orderBy: { order: 'asc' } } },
  });
  if (!position) return res.status(404).json({ success: false, error: 'Position not found' });

  const eligibility = await computeEligibility({
    workspaceGroupId,
    position,
    robloxUserId: userId,
  });
  return res.status(200).json({ success: true, position: serializeBigInts(position), eligibility });
});
