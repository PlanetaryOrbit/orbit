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
  if (Number.isNaN(workspaceGroupId))
    return res.status(400).json({ success: false, error: 'Invalid workspace' });

  if (req.method === 'GET') {
    const includeQuestions = req.query.includeQuestions === 'true';
    const positions = await (prisma as any).applicationPosition.findMany({
      where: { workspaceGroupId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { applications: true, questions: true } },
        ...(includeQuestions ? { questions: { orderBy: { order: 'asc' } } } : {}),
      },
    });
    return res.status(200).json({ success: true, positions: serializeBigInts(positions) });
  }

  if (req.method === 'POST') {
    // manage-only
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

    const title = sanitizeText(req.body?.title, 120);
    if (!title) return res.status(400).json({ success: false, error: 'Title is required' });

    const status = req.body?.status === 'open' ? 'open' : 'closed';
    const cooldownDays = parsePositiveInt(req.body?.cooldownDays) ?? 0;
    const maxOpenApplications = Math.max(1, parsePositiveInt(req.body?.maxOpenApplications) ?? 1);
    const minGroupRank =
      req.body?.minGroupRank === '' || req.body?.minGroupRank == null
        ? null
        : parsePositiveInt(req.body?.minGroupRank);
    const minAccountAgeDays =
      req.body?.minAccountAgeDays === '' || req.body?.minAccountAgeDays == null
        ? null
        : parsePositiveInt(req.body?.minAccountAgeDays);
    const autoRankTargetRoleId =
      req.body?.autoRankTargetRoleId === '' || req.body?.autoRankTargetRoleId == null
        ? null
        : parsePositiveInt(req.body?.autoRankTargetRoleId);
    const closeDate = req.body?.closeDate ? new Date(req.body.closeDate) : null;
    if (closeDate && isNaN(closeDate.getTime()))
      return res.status(400).json({ success: false, error: 'Invalid close date' });

    const position = await (prisma as any).applicationPosition.create({
      data: {
        workspaceGroupId,
        title,
        description: sanitizeOptionalText(req.body?.description, 4000),
        requirements: sanitizeOptionalText(req.body?.requirements, 4000),
        status,
        department: sanitizeOptionalText(req.body?.department, 120),
        minGroupRank,
        minAccountAgeDays,
        cooldownDays,
        maxOpenApplications,
        autoRankTargetRoleId,
        closeDate,
        createdById: (req as any).auth?.userId ? BigInt((req as any).auth.userId) : null,
      },
    });

    try {
      await logAudit(
        workspaceGroupId,
        (req as any).auth?.userId || null,
        'applications.position.create',
        `application_position:${position.id}`,
        {
          after: { id: position.id, title: position.title, status: position.status },
        },
      );
    } catch {}

    return res.status(200).json({ success: true, position: serializeBigInts(position) });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

export default withPermissionCheck(handler, [
  'applications.view',
  'applications.review',
  'applications.manage',
]);
