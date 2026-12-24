import { getConfig, setConfig } from '@/utils/configEngine';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  value?: any;
};

async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method === 'GET') {
    const config = await getConfig('applications', parseInt(req.query.id as string));
    return res.status(200).json({ success: true, value: config || { enabled: false } });
  }

  if (req.method === 'PATCH') {
    const workspaceId = parseInt(req.query.id as string);
    const before = await getConfig('applications', workspaceId);
    const after = { enabled: !!req.body.enabled };
    await setConfig('applications', after, workspaceId);
    try {
      const { logAudit } = await import('@/utils/logs');
      await logAudit(
        workspaceId,
        (req as any).auth?.userId || null,
        'settings.applications.update',
        'applications',
        { before, after },
      );
    } catch {}
    return res.status(200).json({ success: true, value: after });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

export default withPermissionCheck(handler, 'manage_features');
