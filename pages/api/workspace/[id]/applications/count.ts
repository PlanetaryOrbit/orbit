import prisma from '@/utils/database';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'GET')
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    const workspaceGroupId = parseInt(req.query.id as string);
    const [pending, accepted, denied, total] = await Promise.all([
      (prisma as any).applicationSubmission.count({
        where: { workspaceGroupId, status: 'pending' },
      }),
      (prisma as any).applicationSubmission.count({
        where: { workspaceGroupId, status: 'accepted' },
      }),
      (prisma as any).applicationSubmission.count({
        where: { workspaceGroupId, status: 'denied' },
      }),
      (prisma as any).applicationSubmission.count({ where: { workspaceGroupId } }),
    ]);

    // average review time in hours for reviewed applications
    const reviewed = await (prisma as any).applicationSubmission.findMany({
      where: { workspaceGroupId, reviewedAt: { not: null } },
      select: { createdAt: true, reviewedAt: true },
      take: 500,
      orderBy: { reviewedAt: 'desc' },
    });
    const avgReviewHours = reviewed.length
      ? Math.round(
          (reviewed.reduce(
            (acc: number, r: any) =>
              acc + (new Date(r.reviewedAt!).getTime() - new Date(r.createdAt).getTime()) / 3600000,
            0,
          ) /
            reviewed.length) *
            10,
        ) / 10
      : null;

    return res
      .status(200)
      .json({ success: true, pending, accepted, denied, total, avgReviewHours });
  },
  ['applications.view', 'applications.review', 'applications.manage'],
);
