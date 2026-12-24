import { serializeBigInts, validateQuestionPayload } from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    const workspaceGroupId = parseInt(req.query.id as string);
    const positionId = String(req.query.positionId || '');
    const position = await (prisma as any).applicationPosition.findFirst({
      where: { id: positionId, workspaceGroupId },
      select: { id: true },
    });
    if (!position) return res.status(404).json({ success: false, error: 'Position not found' });

    if (req.method === 'GET') {
      const questions = await (prisma as any).applicationQuestion.findMany({
        where: { positionId },
        orderBy: { order: 'asc' },
      });
      return res.status(200).json({ success: true, questions: serializeBigInts(questions) });
    }

    if (req.method === 'POST') {
      const parsed = validateQuestionPayload(req.body);
      if ('error' in parsed) return res.status(400).json({ success: false, error: parsed.error });

      const count = await (prisma as any).applicationQuestion.count({ where: { positionId } });
      const q = await (prisma as any).applicationQuestion.create({
        data: {
          positionId,
          ...parsed.value,
          order: parsed.value.order ?? count,
        },
      });
      try {
        await logAudit(
          workspaceGroupId,
          (req as any).auth?.userId || null,
          'applications.question.create',
          `application_question:${q.id}`,
          { after: { positionId, label: q.label, type: q.type } },
        );
      } catch {}
      return res.status(200).json({ success: true, question: serializeBigInts(q) });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  },
  ['applications.manage'],
);
