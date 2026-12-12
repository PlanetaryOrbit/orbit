import { AuthenticatedRequest } from '@/lib/withAuth';
import { fetchworkspace, getConfig, setConfig } from '@/utils/configEngine';
import prisma, { inactivityNotice } from '@/utils/database';
import { logAudit } from '@/utils/logs';
// import { withAuth } from '@/lib/withSession'
import { withPermissionCheck } from '@/utils/permissionsManager';
import { getUsername, getThumbnail, getDisplayName } from '@/utils/userinfoEngine';
// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiRequest, NextApiResponse } from 'next';
import * as noblox from 'noblox.js';
type Data = {
  success: boolean;
  error?: string;
  quota?: any;
};

export default withPermissionCheck(handler, 'delete_quotas');

export async function handler(req: AuthenticatedRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'DELETE')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  if (!req.auth.userId) return res.status(401).json({ success: false, error: 'Not logged in' });
  if (!req.query.qid || typeof req.query.qid !== 'string')
    return res.status(400).json({ success: false, error: 'Missing or invalid quota id' });

  try {
    const workspaceId = parseInt(req.query.id as string);
    const quota = await prisma.quota.findFirst({
      where: { id: req.query.qid as string, workspaceGroupId: workspaceId },
      include: { quotaRoles: { include: { role: true } } },
    });
    if (!quota) {
      return res.status(404).json({ success: false, error: 'Quota not found' });
    }
    await prisma.quotaRole.deleteMany({
      where: {
        quotaId: quota.id,
      },
    });

    await prisma.quotaDepartment.deleteMany({
      where: {
        quotaId: quota.id,
      },
    });

    await prisma.quota.deleteMany({
      where: {
        id: quota.id,
        workspaceGroupId: workspaceId,
      },
    });

    try {
      await logAudit(
        workspaceId,
        (req as any).auth?.userId || null,
        'activity.quota.delete',
        `quota:${quota?.name || req.query.qid}`,
        { id: quota.id, name: quota?.name, type: quota?.type, value: quota?.value },
      );
    } catch (e) {}

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error deleting quota:', error);
    return res.status(500).json({ success: false, error: 'Something went wrong' });
  }
}
