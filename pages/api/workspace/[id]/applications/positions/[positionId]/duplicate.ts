import { serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'POST')
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    const workspaceGroupId = parseInt(req.query.id as string);
    const positionId = String(req.query.positionId || '');
    const existing = await (prisma as any).applicationPosition.findFirst({
      where: { id: positionId, workspaceGroupId },
      include: { questions: { orderBy: { order: 'asc' } } },
    });
    if (!existing) return res.status(404).json({ success: false, error: 'Position not found' });

    const copy = await (prisma as any).applicationPosition.create({
      data: {
        workspaceGroupId,
        title: `${existing.title} (Copy)`.slice(0, 120),
        description: existing.description,
        requirements: existing.requirements,
        status: 'closed',
        department: existing.department,
        minGroupRank: existing.minGroupRank,
        minAccountAgeDays: existing.minAccountAgeDays,
        cooldownDays: existing.cooldownDays,
        maxOpenApplications: existing.maxOpenApplications,
        autoRankTargetRoleId: existing.autoRankTargetRoleId,
        closeDate: existing.closeDate,
        createdById: (req as any).auth?.userId ? BigInt((req as any).auth.userId) : null,
        questions: {
          create: existing.questions.map((q: any) => ({
            label: q.label,
            helpText: q.helpText,
            type: q.type,
            options: q.options as any,
            required: q.required,
            minLength: q.minLength,
            maxLength: q.maxLength,
            order: q.order,
          })),
        },
      },
      include: { questions: { orderBy: { order: 'asc' } } },
    });

    try {
      await logAudit(
        workspaceGroupId,
        (req as any).auth?.userId || null,
        'applications.position.duplicate',
        `application_position:${copy.id}`,
        {
          before: { sourceId: existing.id },
          after: { id: copy.id, title: copy.title },
        },
      );
    } catch {}

    return res.status(200).json({ success: true, position: serializeBigInts(copy) });
  },
  ['applications.manage'],
);
