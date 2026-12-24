import {
  parsePositiveInt,
  sanitizeOptionalText,
  sanitizeText,
  serializeBigInts,
} from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const workspaceGroupId = parseInt(req.query.id as string);
  const positionId = String(req.query.positionId || '');
  if (!positionId) return res.status(400).json({ success: false, error: 'Missing position id' });

  const existing = await (prisma as any).applicationPosition.findFirst({
    where: { id: positionId, workspaceGroupId },
    include: { questions: { orderBy: { order: 'asc' } } },
  });
  if (!existing) return res.status(404).json({ success: false, error: 'Position not found' });

  if (req.method === 'GET') {
    return res.status(200).json({ success: true, position: serializeBigInts(existing) });
  }

  if (req.method === 'PATCH') {
    const user = await prisma.user.findFirst({
      where: { userid: BigInt((req as any).auth.userId) },
      include: {
        roles: { where: { workspaceGroupId } },
        workspaceMemberships: { where: { workspaceGroupId } },
      },
    });
    const isAdmin = !!user?.workspaceMemberships?.[0]?.isAdmin;
    const canManage =
      isAdmin ||
      !!user?.roles?.some(
        (r: any) =>
          r.permissions.includes('applications.manage') || r.permissions.includes('admin'),
      );
    if (!canManage)
      return res
        .status(403)
        .json({ success: false, error: 'You do not have permission to manage applications' });

    const title =
      req.body?.title !== undefined ? sanitizeText(req.body?.title, 120) : existing.title;
    if (!title) return res.status(400).json({ success: false, error: 'Title is required' });

    const status =
      req.body?.status !== undefined
        ? req.body.status === 'open'
          ? 'open'
          : 'closed'
        : existing.status;
    const closeDateRaw = req.body?.closeDate;
    const closeDate =
      closeDateRaw === undefined
        ? existing.closeDate
        : closeDateRaw
          ? new Date(closeDateRaw)
          : null;
    if (closeDate && isNaN(new Date(closeDate).getTime()))
      return res.status(400).json({ success: false, error: 'Invalid close date' });

    const updated = await (prisma as any).applicationPosition.update({
      where: { id: existing.id },
      data: {
        title,
        description:
          req.body?.description !== undefined
            ? sanitizeOptionalText(req.body.description, 4000)
            : existing.description,
        requirements:
          req.body?.requirements !== undefined
            ? sanitizeOptionalText(req.body.requirements, 4000)
            : existing.requirements,
        status,
        department:
          req.body?.department !== undefined
            ? sanitizeOptionalText(req.body.department, 120)
            : existing.department,
        minGroupRank:
          req.body?.minGroupRank !== undefined
            ? req.body.minGroupRank === '' || req.body.minGroupRank == null
              ? null
              : parsePositiveInt(req.body.minGroupRank)
            : existing.minGroupRank,
        minAccountAgeDays:
          req.body?.minAccountAgeDays !== undefined
            ? req.body.minAccountAgeDays === '' || req.body.minAccountAgeDays == null
              ? null
              : parsePositiveInt(req.body.minAccountAgeDays)
            : existing.minAccountAgeDays,
        cooldownDays:
          req.body?.cooldownDays !== undefined
            ? (parsePositiveInt(req.body.cooldownDays) ?? 0)
            : existing.cooldownDays,
        maxOpenApplications:
          req.body?.maxOpenApplications !== undefined
            ? Math.max(1, parsePositiveInt(req.body.maxOpenApplications) ?? 1)
            : existing.maxOpenApplications,
        autoRankTargetRoleId:
          req.body?.autoRankTargetRoleId !== undefined
            ? req.body.autoRankTargetRoleId === '' || req.body.autoRankTargetRoleId == null
              ? null
              : parsePositiveInt(req.body.autoRankTargetRoleId)
            : existing.autoRankTargetRoleId,
        closeDate,
      },
    });

    try {
      await logAudit(
        workspaceGroupId,
        (req as any).auth?.userId || null,
        'applications.position.update',
        `application_position:${existing.id}`,
        {
          before: { title: existing.title, status: existing.status },
          after: { title: updated.title, status: updated.status },
        },
      );
    } catch {}

    return res.status(200).json({ success: true, position: serializeBigInts(updated) });
  }

  if (req.method === 'DELETE') {
    const user = await prisma.user.findFirst({
      where: { userid: BigInt((req as any).auth.userId) },
      include: {
        roles: { where: { workspaceGroupId } },
        workspaceMemberships: { where: { workspaceGroupId } },
      },
    });
    const isAdmin = !!user?.workspaceMemberships?.[0]?.isAdmin;
    const canManage =
      isAdmin ||
      !!user?.roles?.some(
        (r: any) =>
          r.permissions.includes('applications.manage') || r.permissions.includes('admin'),
      );
    if (!canManage)
      return res
        .status(403)
        .json({ success: false, error: 'You do not have permission to manage applications' });

    await (prisma as any).applicationPosition.delete({ where: { id: existing.id } });
    try {
      await logAudit(
        workspaceGroupId,
        (req as any).auth?.userId || null,
        'applications.position.delete',
        `application_position:${existing.id}`,
        {
          before: { id: existing.id, title: existing.title },
        },
      );
    } catch {}
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

export default withPermissionCheck(handler, [
  'applications.view',
  'applications.review',
  'applications.manage',
]);
