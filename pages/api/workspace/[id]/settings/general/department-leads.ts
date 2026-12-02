import { withAuth } from '@/lib/withAuth';
import { getConfig, setConfig } from '@/utils/configEngine';
import {
  DEPARTMENT_LEADS_CONFIG_KEY,
  syncLineManagersFromDepartmentLeads,
} from '@/utils/departmentLeads';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  value?: { enabled: boolean };
};

export default withAuth(handler);

async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  const workspaceGroupId = parseInt(req.query.id as string, 10);
  if (!workspaceGroupId) {
    return res.status(400).json({ success: false, error: 'Invalid workspace' });
  }

  if (req.method === 'GET') {
    const config = await getConfig(DEPARTMENT_LEADS_CONFIG_KEY, workspaceGroupId);
    return res.status(200).json({
      success: true,
      value: { enabled: Boolean(config?.enabled) },
    });
  }

  if (req.method === 'PATCH') {
    return withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse<Data>) => {
      const enabled = Boolean(req.body?.enabled);
      await setConfig(DEPARTMENT_LEADS_CONFIG_KEY, { enabled }, workspaceGroupId);

      if (enabled) {
        await syncLineManagersFromDepartmentLeads(workspaceGroupId);
      }

      try {
        const { logAudit } = await import('@/utils/logs');
        await logAudit(
          workspaceGroupId,
          (req as any).auth?.userId || null,
          'settings.update',
          'department_leads',
          { enabled },
        );
      } catch {}

      return res.status(200).json({ success: true, value: { enabled } });
    }, 'manage_features')(req, res);
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
