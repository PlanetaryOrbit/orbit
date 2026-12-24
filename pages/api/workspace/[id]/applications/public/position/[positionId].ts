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
  const positionId = String(req.query.positionId || '');
  if (!(await rateLimitPublic(req, res, `public-app-position:${workspaceGroupId}`, 120, 60 * 1000)))
    return;
  const auth = await authenticatePublicApplicationApi(req, res, workspaceGroupId);
  if (!auth) return;

  const position = await (prisma as any).applicationPosition.findFirst({
    where: { id: positionId, workspaceGroupId },
    include: { questions: { orderBy: { order: 'asc' } } },
  });
  if (!position) return res.status(404).json({ success: false, error: 'Position not found' });
  return res.status(200).json({ success: true, position: serializeBigInts(position) });
}
