import cache from '@/utils/cache';
import { fetchworkspace } from '@/utils/configEngine';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { invalidateWorkspacePermissions, withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';
import * as noblox from 'noblox.js';

type Data = {
  success: boolean;
  error?: string;
};

const KNOWN_PERMISSIONS = new Set([
  'admin',
  'view_wall',
  'post_on_wall',
  'post_wall_comments',
  'view_members',
  'manage_members',
  'reset_activity',
  'manage_activity',
  'view_entire_groups_activity',
  'edit_member_details',
  'assign_department_members',
  'create_entitlements',
  'create_inactivity_notices',
  'manage_entitlements',
  'manage_inactivity_notices',
  'view_staff_config',
  'create_staff_config',
  'edit_staff_config',
  'manage_sessions',
  'view_compliance',
  'represent_alliance',
  'manage_alliances',
  'manage_apikeys',
  'post_on_behalf',
  'suspend_users',
  'moderate_user_documents',
  'moderate_documents',
  'logbook_admin',
  'delete_docs',
  'edit_docs',
  'create_docs',
  'manage_policies',
  'create_policies',
  'edit_policies',
  'delete_policies',
  'acknowledge_policies',
  'assign_policies',
  'view_compliance',
  'view_audit_logs',
  'view_quotas',
  'manage_quotas',
  'review_quota_requests',
  'leaderboard_view',
  'leaderboard_manage',
]);

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  const workspaceId = parseInt(req.query.id as string);
  const roleId = req.query.roleid;

  if (typeof roleId !== 'string' || !roleId) {
    return res.status(400).json({ success: false, error: 'Invalid role ID' });
  }
  if (Number.isNaN(workspaceId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }

  if (req.body.name !== undefined && typeof req.body.name !== 'string') {
    return res.status(400).json({ success: false, error: 'Invalid role name' });
  }
  if (req.body.permissions !== undefined) {
    if (
      !Array.isArray(req.body.permissions) ||
      req.body.permissions.some((p: unknown) => typeof p !== 'string')
    ) {
      return res.status(400).json({ success: false, error: 'Invalid permissions' });
    }
    const invalid = req.body.permissions.filter((p: string) => !KNOWN_PERMISSIONS.has(p));
    if (invalid.length > 0) {
      return res
        .status(400)
        .json({ success: false, error: `Unknown permissions: ${invalid.join(', ')}` });
    }
  }
  if (req.body.groupRoles !== undefined) {
    if (
      !Array.isArray(req.body.groupRoles) ||
      req.body.groupRoles.some((r: unknown) => typeof r !== 'string' && typeof r !== 'number')
    ) {
      return res.status(400).json({ success: false, error: 'Invalid groupRoles' });
    }
  }

  const role = await prisma.role.findFirst({
    where: {
      id: roleId,
      workspaceGroupId: workspaceId,
    },
  });

  if (!role) {
    return res.status(404).json({
      success: false,
      error: 'Role not found',
    });
  }

  const groupRoles = req.body.groupRoles || [];

  if (groupRoles.length > 0) {
    const workspace = await fetchworkspace(workspaceId);

    if (!workspace) {
      return res.status(404).json({
        success: false,
        error: 'Workspace not found',
      });
    }

    const robloxRoles = await noblox.getRoles(workspace.groupId);
    const guestRole = robloxRoles.find((r) => r.rank === 0);

    if (
      guestRole &&
      groupRoles
        .map(BigInt)
        .map(String)
        .includes(String(BigInt(guestRole.id)))
    ) {
      return res.status(400).json({
        success: false,
        error: 'Guest rank cannot be assigned to roles',
      });
    }

    const conflictingRoles = await prisma.role.findMany({
      where: {
        workspaceGroupId: workspaceId,
        id: {
          not: roleId,
        },
        groupRoles: {
          hasSome: groupRoles.map((id: string | number) => BigInt(id)),
        },
      },
    });

    if (conflictingRoles.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Each rank can only be assigned to one role.',
      });
    }
  }

  await prisma.role.updateMany({
    where: {
      id: roleId,
      workspaceGroupId: workspaceId,
    },
    data: {
      name: req.body.name ?? role.name,
      permissions: req.body.permissions ?? role.permissions,
      groupRoles: (req.body.groupRoles ?? role.groupRoles) as any,
      color: req.body.color === undefined ? role.color : req.body.color || null,
    },
  });

  invalidateWorkspacePermissions(workspaceId);

  let after;

  try {
    after = await prisma.role.findFirst({
      where: {
        id: roleId,
        workspaceGroupId: workspaceId,
      },
    });

    await logAudit(
      workspaceId,
      (req as any).auth?.userId || null,
      'settings.roles.update',
      `role:${roleId}`,
      {
        roleName: after?.name || role.name,
        workspaceGroupId: workspaceId,
        before: role,
        after,
      },
    );
  } catch {}

  const roleCacheKey = `workspace:${workspaceId}:roles`;

  await cache.del(roleCacheKey);

  const updatedRoles = await prisma.role.findMany({
    where: {
      workspaceGroupId: workspaceId,
    },
    orderBy: {
      position: 'asc',
    },
  });

  await cache.set(roleCacheKey, updatedRoles, 300);

  return res.status(200).json({
    success: true,
  });
}
