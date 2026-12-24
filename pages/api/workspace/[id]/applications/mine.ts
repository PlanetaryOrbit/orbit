import { serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const userId = BigInt((req as any).auth.userId);

  const apps = await (prisma as any).applicationSubmission.findMany({
    where: { workspaceGroupId, applicantRobloxId: userId },
    orderBy: { createdAt: 'desc' },
    include: {
      position: { select: { id: true, title: true, status: true } },
      reviewer: { select: { userid: true, username: true, picture: true } },
    },
    take: 100,
  });

  return res.status(200).json({ success: true, applications: serializeBigInts(apps) });
});
