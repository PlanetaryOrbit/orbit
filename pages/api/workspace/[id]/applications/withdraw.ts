import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const userId = BigInt((req as any).auth.userId);
  const id = String(req.body?.id || '');
  if (!id) return res.status(400).json({ success: false, error: 'Missing application id' });

  const app = await (prisma as any).applicationSubmission.findFirst({
    where: { id, workspaceGroupId, applicantRobloxId: userId },
  });
  if (!app) return res.status(404).json({ success: false, error: 'Application not found' });
  if (app.status !== 'pending')
    return res
      .status(400)
      .json({ success: false, error: 'Only pending applications can be withdrawn' });

  await (prisma as any).applicationSubmission.update({
    where: { id: app.id },
    data: { status: 'withdrawn', reviewedAt: new Date() },
  });
  try {
    await logAudit(workspaceGroupId, userId, 'applications.withdraw', `application:${app.id}`, {
      before: { status: app.status },
      after: { status: 'withdrawn' },
    });
  } catch {}
  return res.status(200).json({ success: true });
});
