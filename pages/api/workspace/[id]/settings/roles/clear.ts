import cache from '@/utils/cache';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { invalidateWorkspacePermissions, withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  roles?: unknown[];
};

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const workspaceId = Number.parseInt(req.query.id as string, 10);
  if (!Number.isFinite(workspaceId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }

  try {
    const roles = await prisma.$transaction(async (tx) => {
      const existing = await tx.role.findMany({
        where: { workspaceGroupId: workspaceId },
        include: { members: { select: { userid: true } } },
      });

      for (const role of existing) {
        for (const member of role.members) {
          await tx.user.update({
            where: { userid: member.userid },
            data: { roles: { disconnect: { id: role.id } } },
          });
        }
      }

      await tx.roleMember.deleteMany({
        where: { role: { workspaceGroupId: workspaceId } },
      });

      await tx.role.deleteMany({
        where: { workspaceGroupId: workspaceId, isOwnerRole: false },
      });

      await tx.workspaceMember.deleteMany({
        where: { workspaceGroupId: workspaceId, isAdmin: false },
      });

      const remaining = await tx.role.count({ where: { workspaceGroupId: workspaceId } });
      if (remaining === 0) {
        await tx.role.create({
          data: {
            workspaceGroupId: workspaceId,
            name: 'Staff',
            permissions: [],
            groupRoles: [],
            position: 0,
            isOwnerRole: false,
          },
        });
      }

      return tx.role.findMany({
        where: { workspaceGroupId: workspaceId },
        orderBy: { position: 'asc' },
      });
    });

    invalidateWorkspacePermissions(workspaceId);
    await cache.del(`workspace:${workspaceId}:roles`);

    try {
      await logAudit(
        workspaceId,
        (req as { auth?: { userId?: number } }).auth?.userId || null,
        'settings.roles.clear',
        'all roles',
      );
    } catch {}

    return res.json({
      success: true,
      roles: roles.map((role) => ({
        ...role,
        groupRoles: role.groupRoles.map(String),
      })),
    });
  } catch (error) {
    console.error('Failed to clear roles:', error);
    return res.status(500).json({ success: false, error: 'Failed to clear roles' });
  }
}
