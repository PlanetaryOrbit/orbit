import { sanitizeText, serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    const workspaceGroupId = parseInt(req.query.id as string);
    const applicationId = String(req.query.applicationId || '');

    const app = await (prisma as any).applicationSubmission.findFirst({
      where: { id: applicationId, workspaceGroupId },
      select: { id: true },
    });
    if (!app) return res.status(404).json({ success: false, error: 'Application not found' });

    if (req.method === 'GET') {
      const comments = await (prisma as any).applicationComment.findMany({
        where: { applicationId },
        orderBy: { createdAt: 'desc' },
        include: { author: { select: { userid: true, username: true, picture: true } } },
      });
      return res.status(200).json({ success: true, comments: serializeBigInts(comments) });
    }

    if (req.method === 'POST') {
      const content = sanitizeText(req.body?.content, 2000);
      if (!content)
        return res.status(400).json({ success: false, error: 'Comment cannot be empty' });
      const authorId = BigInt((req as any).auth.userId);
      const comment = await (prisma as any).applicationComment.create({
        data: { applicationId, authorId, content },
        include: { author: { select: { userid: true, username: true, picture: true } } },
      });
      try {
        await logAudit(
          workspaceGroupId,
          authorId,
          'applications.comment.create',
          `application:${applicationId}`,
          { commentId: comment.id },
        );
      } catch {}
      return res.status(200).json({ success: true, comment: serializeBigInts(comment) });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  },
  ['applications.view', 'applications.review', 'applications.manage'],
);
