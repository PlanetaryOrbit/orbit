import cache from '@/utils/cache';
import { syncGroupMembers, withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  added?: number;
  updated?: number;
  checked?: number;
};

const syncingWorkspaces = new Set<number>();

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const workspaceId = Number.parseInt(req.query.id as string, 10);
  if (!Number.isFinite(workspaceId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }

  if (syncingWorkspaces.has(workspaceId)) {
    return res.status(409).json({
      success: false,
      error: 'A member sync is already running for this workspace',
    });
  }

  syncingWorkspaces.add(workspaceId);

  try {
    const result = await syncGroupMembers(workspaceId);
    await cache.del(`workspace:${workspaceId}:roles`);

    return res.json({
      success: true,
      added: result.added,
      updated: result.updated,
      checked: result.checked,
    });
  } catch (error) {
    console.error('Error syncing members:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to sync members',
    });
  } finally {
    syncingWorkspaces.delete(workspaceId);
  }
}
