import prisma from '@/utils/database';
import { sendRankChangedEmail } from '@/utils/emailEvents';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
};

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  const workspaceId = parseInt(req.query.id as string);
  const userId = parseInt(req.query.userid as string);
  const roleId = req.body?.role;

  if (!Number.isFinite(workspaceId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }
  if (!Number.isFinite(userId)) {
    return res.status(400).json({ success: false, error: 'Invalid user ID' });
  }
  if (typeof roleId !== 'string' || !roleId) {
    return res.status(400).json({ success: false, error: 'Invalid role ID' });
  }

  const user = await prisma.user.findUnique({
    where: {
      userid: userId,
    },
    include: {
      roles: {
        where: {
          workspaceGroupId: workspaceId,
        },
      },
      workspaceMemberships: {
        where: {
          workspaceGroupId: workspaceId,
        },
      },
    },
  });
  if (!user || !user.workspaceMemberships.length) {
    return res.status(404).json({ success: false, error: 'User not found in this workspace' });
  }
  if (!user.roles.length) {
    return res.status(404).json({ success: false, error: 'User not found in this workspace' });
  }

  const newrole = await prisma.role.findFirst({
    where: {
      id: roleId,
      workspaceGroupId: workspaceId,
    },
  });
  if (!newrole) {
    // Avoid leaking whether a role exists in another workspace.
    try {
      await logAudit(
        workspaceId,
        (req as any).auth?.userId || null,
        'settings.users.update.denied',
        `user:${userId}`,
        { reason: 'role_not_in_workspace', targetUserId: userId, roleId },
      );
    } catch {}
    return res.status(404).json({ success: false, error: 'Role not found' });
  }

  await prisma.user.update({
    where: {
      userid: userId,
    },
    data: {
      roles: {
        disconnect: {
          id: user.roles[0].id,
        },
        connect: {
          id: newrole.id,
        },
      },
    },
  });
  await prisma.roleMember.deleteMany({
    where: {
      userId,
      roleId: user.roles[0].id,
    },
  });
  await prisma.roleMember.upsert({
    where: {
      roleId_userId: {
        roleId: newrole.id,
        userId: BigInt(userId),
      },
    },
    update: {
      manuallyAdded: true,
    },
    create: {
      roleId: newrole.id,
      userId: BigInt(userId),
      manuallyAdded: true,
    },
  });

  try {
    await logAudit(
      workspaceId,
      (req as any).auth?.userId || null,
      'settings.users.update',
      `user:${userId}`,
      {
        before: { role: user.roles[0].id },
        after: { role: newrole.id },
        userId,
        workspaceGroupId: workspaceId,
      },
    );
  } catch (e) {}

  if (user.roles[0].id !== newrole.id) {
    await sendRankChangedEmail(BigInt(userId), {
      workspaceGroupId: workspaceId,
      previousRoleName: user.roles[0].name,
      newRoleName: newrole.name,
    });
  }

  res.status(200).json({ success: true });
}
