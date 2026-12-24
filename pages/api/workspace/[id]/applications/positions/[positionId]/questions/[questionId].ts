import { serializeBigInts, validateQuestionPayload } from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    const workspaceGroupId = parseInt(req.query.id as string);
    const positionId = String(req.query.positionId || '');
    const questionId = String(req.query.questionId || '');

    const question = await (prisma as any).applicationQuestion.findFirst({
      where: { id: questionId, positionId, position: { workspaceGroupId } },
    });
    if (!question) return res.status(404).json({ success: false, error: 'Question not found' });

    if (req.method === 'PATCH') {
      const parsed = validateQuestionPayload({
        ...question,
        ...req.body,
        type: req.body?.type ?? question.type,
      });
      if ('error' in parsed) return res.status(400).json({ success: false, error: parsed.error });

      const updated = await (prisma as any).applicationQuestion.update({
        where: { id: question.id },
        data: {
          label: parsed.value.label,
          helpText: parsed.value.helpText,
          type: parsed.value.type,
          options: parsed.value.options as any,
          required: parsed.value.required,
          minLength: parsed.value.minLength,
          maxLength: parsed.value.maxLength,
          order:
            req.body?.order !== undefined
              ? Number.isFinite(Number(req.body.order))
                ? Math.max(0, Math.floor(Number(req.body.order)))
                : question.order
              : question.order,
        },
      });
      try {
        await logAudit(
          workspaceGroupId,
          (req as any).auth?.userId || null,
          'applications.question.update',
          `application_question:${question.id}`,
          { before: { label: question.label }, after: { label: updated.label } },
        );
      } catch {}
      return res.status(200).json({ success: true, question: serializeBigInts(updated) });
    }

    if (req.method === 'DELETE') {
      await (prisma as any).applicationQuestion.delete({ where: { id: question.id } });
      try {
        await logAudit(
          workspaceGroupId,
          (req as any).auth?.userId || null,
          'applications.question.delete',
          `application_question:${question.id}`,
          { before: { label: question.label, positionId } },
        );
      } catch {}
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  },
  ['applications.manage'],
);
