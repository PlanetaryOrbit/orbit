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

  const actorId = BigInt((req as { auth?: { userId?: number } }).auth?.userId ?? 0);
  if (!actorId) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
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

      const keepUserIds = new Set<bigint>([actorId]);
      const admins = await tx.workspaceMember.findMany({
        where: { workspaceGroupId: workspaceId, isAdmin: true },
        select: { userId: true },
      });
      for (const admin of admins) keepUserIds.add(admin.userId);

      const owners = await tx.user.findMany({
        where: { isOwner: true },
        select: { userid: true },
      });
      for (const owner of owners) keepUserIds.add(owner.userid);

      await tx.workspaceMember.deleteMany({
        where: {
          workspaceGroupId: workspaceId,
          isAdmin: false,
          userId: { notIn: [...keepUserIds] },
        },
      });

      for (const userId of keepUserIds) {
        await tx.workspaceMember.upsert({
          where: {
            workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId },
          },
          update: { isAdmin: true },
          create: {
            workspaceGroupId: workspaceId,
            userId,
            isAdmin: true,
            joinDate: new Date(),
          },
        });
      }

      let staffRole = await tx.role.findFirst({
        where: { workspaceGroupId: workspaceId },
        orderBy: { position: 'asc' },
      });

      if (!staffRole) {
        staffRole = await tx.role.create({
          data: {
            workspaceGroupId: workspaceId,
            name: 'Staff',
            permissions: ['admin'],
            groupRoles: [],
            position: 0,
            isOwnerRole: false,
          },
        });
      } else if (!staffRole.permissions.includes('admin')) {
        staffRole = await tx.role.update({
          where: { id: staffRole.id },
          data: { permissions: [...staffRole.permissions, 'admin'] },
        });
      }

      for (const userId of keepUserIds) {
        await tx.user.update({
          where: { userid: userId },
          data: { roles: { connect: { id: staffRole.id } } },
        });
      }

      return tx.role.findMany({
        where: { workspaceGroupId: workspaceId },
        orderBy: { position: 'asc' },
      });
    });

    invalidateWorkspacePermissions(workspaceId);
    await cache.del(`workspace:${workspaceId}:roles`);
    await cache.del(`user:${actorId}:profile`);

    try {
      await logAudit(workspaceId, Number(actorId), 'settings.roles.clear', 'all roles');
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
