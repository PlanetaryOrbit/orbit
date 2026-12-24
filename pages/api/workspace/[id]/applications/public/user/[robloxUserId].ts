import {
  authenticatePublicApplicationApi,
  parseRobloxUserId,
  rateLimitPublic,
  serializeBigInts,
} from '@/utils/applications';
import prisma from '@/utils/database';
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const robloxUserId = parseRobloxUserId(req.query.robloxUserId);
  if (!robloxUserId) return res.status(400).json({ success: false, error: 'Invalid robloxUserId' });
  if (
    !(await rateLimitPublic(
      req,
      res,
      `public-app-user:${workspaceGroupId}:${robloxUserId.toString()}`,
      60,
      60 * 1000,
    ))
  )
    return;
  const auth = await authenticatePublicApplicationApi(req, res, workspaceGroupId);
  if (!auth) return;

  const apps = await (prisma as any).applicationSubmission.findMany({
    where: { workspaceGroupId, applicantRobloxId: robloxUserId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      status: true,
      createdAt: true,
      reviewedAt: true,
      decisionReason: true,
      position: { select: { id: true, title: true } },
    },
  });
  return res.status(200).json({ success: true, applications: serializeBigInts(apps) });
}
