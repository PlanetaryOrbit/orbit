import prisma from '@/utils/database';
import { syncLineManagersFromDepartmentLeads } from '@/utils/departmentLeads';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id, departmentId } = req.query;
  const workspaceGroupId = parseInt(id as string, 10);
  const { name, color, leadUserId } = req.body;

  if (!workspaceGroupId || !departmentId) {
    return res.status(400).json({ error: 'Invalid workspace or department ID' });
  }

  let nextLeadId: bigint | null | undefined = undefined;
  if (leadUserId === null || leadUserId === '') {
    nextLeadId = null;
  } else if (leadUserId !== undefined) {
    try {
      nextLeadId = BigInt(leadUserId);
    } catch {
      return res.status(400).json({ error: 'Invalid lead user ID' });
    }

    const member = await prisma.workspaceMember.findUnique({
      where: {
        workspaceGroupId_userId: {
          workspaceGroupId,
          userId: nextLeadId,
        },
      },
      select: { userId: true },
    });
    if (!member) {
      return res.status(400).json({ error: 'Lead must be a workspace member' });
    }
  }

  try {
    const department = await prisma.department.update({
      where: {
        id: departmentId as string,
        workspaceGroupId,
      },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(nextLeadId !== undefined ? { leadUserId: nextLeadId } : {}),
      },
      include: {
        leadUser: {
          select: { userid: true, username: true, picture: true },
        },
      },
    });

    if (nextLeadId != null) {
      await syncLineManagersFromDepartmentLeads(workspaceGroupId, {
        departmentIds: [departmentId as string],
      });
    }

    res.status(200).json({
      department: {
        ...department,
        leadUserId: department.leadUserId ? Number(department.leadUserId) : null,
        leadUser: department.leadUser
          ? {
              userid: Number(department.leadUser.userid),
              username: department.leadUser.username,
              picture: department.leadUser.picture,
            }
          : null,
      },
    });
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2025') {
      return res.status(404).json({ error: 'Department not found' });
    }
    console.error('Error updating department:', error);
    res.status(500).json({ error: 'Failed to update department' });
  }
};

export default withPermissionCheck(handler, 'admin');
