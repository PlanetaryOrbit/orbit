import prisma from '@/utils/database';

export const MAIL_PERMISSION = 'use_mail';

const GRANTING_PERMISSIONS = [MAIL_PERMISSION, 'admin'];

export async function hasMailAccess(userId: bigint, isOwner: boolean | null): Promise<boolean> {
  if (isOwner) return true;

  const [adminMemberships, grantingRoles] = await Promise.all([
    prisma.workspaceMember.count({ where: { userId, isAdmin: true } }),
    prisma.role.findMany({
      where: {
        members: { some: { userid: userId } },
        permissions: { hasSome: GRANTING_PERMISSIONS },
      },
      select: { workspaceGroupId: true },
    }),
  ]);

  if (adminMemberships > 0) return true;
  if (grantingRoles.length === 0) return false;

  const memberships = await prisma.workspaceMember.count({
    where: {
      userId,
      workspaceGroupId: { in: grantingRoles.map((role) => role.workspaceGroupId) },
    },
  });

  return memberships > 0;
}
