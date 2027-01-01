import { withKey } from '@/lib/withAuth';
import prisma from '@/utils/database';
import { ALL_PERMISSIONS as VALID_PERMISSIONS } from '@/utils/permissions';
import type { NextApiRequest, NextApiResponse } from 'next';

type ValidPermission = (typeof VALID_PERMISSIONS)[number];

const VALID_PERMISSIONS_SET = new Set<ValidPermission>(VALID_PERMISSIONS);

function validatePermissions(permissions: string[]): {
  valid: boolean;
  invalidPermissions: string[];
} {
  const invalidPermissions: string[] = [];

  for (const permission of permissions) {
    if (!VALID_PERMISSIONS_SET.has(permission as ValidPermission)) {
      invalidPermissions.push(permission);
    }
  }

  return {
    valid: invalidPermissions.length === 0,
    invalidPermissions,
  };
}

export default withKey(handler);

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const workspaceId = Number.parseInt(req.query.id as string);
  if (!workspaceId) {
    return res.status(400).json({ success: false, error: 'Missing workspace ID' });
  }

  if (req.method === 'GET') {
    try {
      const roles = await prisma.role.findMany({
        where: {
          workspaceGroupId: workspaceId,
        },
        select: {
          id: true,
          name: true,
          permissions: true,
          groupRoles: true,
          color: true,
          isOwnerRole: true,
          quotaRoles: {
            select: {
              quota: true,
              role: true,
            },
          },
        },
      });

      const formattedResponse = roles.map((role) => ({
        name: role.name,
        id: role.id,
        color: role.color,
        isOwnerRole: role.isOwnerRole,
        permissions: role.permissions,
        groupRoles: role.groupRoles,
        quota: role.quotaRoles.map((qr) => ({
          quota: qr.quota,
          role: qr.role,
        })),
      }));

      return res.status(200).json({ success: true, data: formattedResponse });
    } catch (error) {
      console.error('Error fetching roles:', error);
      return res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    const { name, permissions, color } = req.body;

    if (!name || typeof name !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Role name is required and must be a string',
      });
    }

    if (!permissions || !Array.isArray(permissions)) {
      return res.status(400).json({
        success: false,
        error: 'Permissions must be an array',
      });
    }

    const { valid, invalidPermissions } = validatePermissions(permissions);

    if (!valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid permissions provided',
        invalidPermissions: invalidPermissions,
        validPermissions: VALID_PERMISSIONS,
      });
    }

    const existingRole = await prisma.role.findFirst({
      where: {
        workspaceGroupId: workspaceId,
        name: name,
      },
    });

    if (existingRole) {
      return res.status(409).json({
        success: false,
        error: 'A role with this name already exists in this workspace',
      });
    }

    try {
      const newRole = await prisma.role.create({
        data: {
          name,
          permissions: permissions,
          color: color || null,
          workspaceGroupId: workspaceId,
          groupRoles: [],
        },
      });

      return res.status(201).json({ success: true, data: newRole });
    } catch (error) {
      console.error('Error creating role:', error);
      return res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}
