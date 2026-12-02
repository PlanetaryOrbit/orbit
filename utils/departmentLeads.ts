import { getConfig } from '@/utils/configEngine';
import prisma from '@/utils/database';

export const DEPARTMENT_LEADS_CONFIG_KEY = 'department_leads';

export async function isDepartmentLeadSyncEnabled(workspaceGroupId: number): Promise<boolean> {
  const config = await getConfig(DEPARTMENT_LEADS_CONFIG_KEY, workspaceGroupId);
  return Boolean(config?.enabled);
}

export async function syncLineManagersFromDepartmentLeads(
  workspaceGroupId: number,
  opts?: { userIds?: bigint[]; departmentIds?: string[] },
): Promise<number> {
  if (!(await isDepartmentLeadSyncEnabled(workspaceGroupId))) return 0;

  const departments = await prisma.department.findMany({
    where: {
      workspaceGroupId,
      leadUserId: { not: null },
      ...(opts?.departmentIds?.length ? { id: { in: opts.departmentIds } } : {}),
    },
    select: { id: true, name: true, leadUserId: true },
    orderBy: { name: 'asc' },
  });

  if (departments.length === 0) return 0;

  const targetDeptIds = departments.map((department) => department.id);

  const members = await prisma.workspaceMember.findMany({
    where: {
      workspaceGroupId,
      ...(opts?.userIds?.length ? { userId: { in: opts.userIds } } : {}),
      departmentMembers: {
        some: { departmentId: { in: targetDeptIds } },
      },
    },
    select: {
      userId: true,
      lineManagerId: true,
      departmentMembers: { select: { departmentId: true } },
    },
  });

  let updated = 0;

  for (const member of members) {
    const memberDeptIds = new Set(member.departmentMembers.map((entry) => entry.departmentId));
    let nextLead: bigint | null = null;

    for (const department of departments) {
      if (!memberDeptIds.has(department.id) || department.leadUserId == null) continue;
      if (department.leadUserId === member.userId) continue;
      nextLead = department.leadUserId;
      break;
    }

    if (nextLead == null) continue;
    if (member.lineManagerId === nextLead) continue;

    await prisma.workspaceMember.update({
      where: {
        workspaceGroupId_userId: {
          workspaceGroupId,
          userId: member.userId,
        },
      },
      data: { lineManagerId: nextLead },
    });
    updated += 1;
  }

  return updated;
}
