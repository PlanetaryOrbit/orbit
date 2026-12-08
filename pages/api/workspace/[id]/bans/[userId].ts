import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { invalidatePermissions, withPermissionCheck } from '@/utils/permissionsManager';
import { invalidateUserWorkspaceCaches, invalidateWorkspaceBan } from '@/utils/workspaceBans';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
};

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const workspaceGroupId = parseInt(req.query.id as string);
  const userId = Number(req.query.userId);

  if (!Number.isFinite(workspaceGroupId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid user ID' });
  }

  const bannedUser = await prisma.user.findUnique({
    where: { userid: BigInt(userId) },
    select: { username: true },
  });

  const deleted = await prisma.workspaceBan.deleteMany({
    where: {
      workspaceGroupId,
      userId: BigInt(userId),
    },
  });

  if (deleted.count === 0) {
    return res.status(404).json({ success: false, error: 'User is not banned' });
  }

  const actorId = (req as any).auth?.userId as bigint | undefined;

  await Promise.all([
    invalidatePermissions(userId, workspaceGroupId),
    invalidateWorkspaceBan(workspaceGroupId, userId),
    invalidateUserWorkspaceCaches(userId),
  ]);

  try {
    await logAudit(workspaceGroupId, actorId ?? null, 'settings.bans.remove', `user:${userId}`, {
      userId,
      username: bannedUser?.username ?? null,
    });
  } catch (e) {}

  return res.status(200).json({ success: true });
}
