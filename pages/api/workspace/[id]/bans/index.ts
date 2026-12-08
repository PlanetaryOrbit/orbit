import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import {
  invalidatePermissions,
  invalidateWorkspacePermissions,
  withPermissionCheck,
} from '@/utils/permissionsManager';
import { getThumbnail, getUsername } from '@/utils/userinfoEngine';
import { invalidateUserWorkspaceCaches, invalidateWorkspaceBan } from '@/utils/workspaceBans';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  bans?: unknown[];
  ban?: unknown;
};

async function lookupRobloxUserId(username: string): Promise<number | null> {
  const response = await fetch('https://users.roblox.com/v1/usernames/users', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      usernames: [username.trim()],
      excludeBannedUsers: false,
    }),
  });

  const text = await response.text();

  if (!response.ok) {
    console.error('[Roblox] Username lookup failed:', {
      username,
      status: response.status,
      statusText: response.statusText,
      body: text,
    });

    throw new Error(`Roblox username lookup failed with HTTP ${response.status}`);
  }

  let data: {
    data?: Array<{
      requestedUsername: string;
      hasVerifiedBadge: boolean;
      id: number;
      name: string;
      displayName: string;
    }>;
  };

  try {
    data = JSON.parse(text);
  } catch {
    console.error('[Roblox] Invalid JSON response:', text);
    throw new Error('Roblox returned invalid JSON');
  }

  return data.data?.[0]?.id ?? null;
}

export default withPermissionCheck(handler, 'admin');

export async function handler(req: NextApiRequest, res: NextApiResponse<Data>) {
  const workspaceGroupId = parseInt(req.query.id as string);

  if (!Number.isFinite(workspaceGroupId)) {
    return res.status(400).json({ success: false, error: 'Invalid workspace ID' });
  }

  if (req.method === 'GET') {
    return listBans(workspaceGroupId, res);
  }

  if (req.method === 'POST') {
    return createBan(req, res, workspaceGroupId);
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

async function listBans(workspaceGroupId: number, res: NextApiResponse<Data>) {
  const bans = await prisma.workspaceBan.findMany({
    where: { workspaceGroupId },
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          userid: true,
          username: true,
          picture: true,
        },
      },
      bannedBy: {
        select: {
          userid: true,
          username: true,
        },
      },
    },
  });

  return res.status(200).json({
    success: true,
    bans: bans.map((ban) => ({
      userId: Number(ban.userId),
      username: ban.user.username ?? `User ${ban.userId}`,
      picture: ban.user.picture ?? getThumbnail(ban.userId),
      reason: ban.reason,
      createdAt: ban.createdAt.toISOString(),
      bannedBy: ban.bannedBy
        ? {
            userId: Number(ban.bannedBy.userid),
            username: ban.bannedBy.username,
          }
        : null,
    })),
  });
}

async function createBan(
  req: NextApiRequest,
  res: NextApiResponse<Data>,
  workspaceGroupId: number,
) {
  const actorId = (req as any).auth?.userId as bigint | undefined;
  const reasonValue = req.body?.reason;
  const reason =
    typeof reasonValue === 'string' && reasonValue.trim() ? reasonValue.trim().slice(0, 500) : null;

  let targetUserId: number | null = null;

  if (req.body?.userId !== undefined && req.body?.userId !== null) {
    const parsed = Number(req.body.userId);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid user ID' });
    }
    targetUserId = parsed;
  } else if (typeof req.body?.username === 'string' && req.body.username.trim()) {
    try {
      targetUserId = await lookupRobloxUserId(req.body.username);
    } catch {
      return res.status(502).json({
        success: false,
        error: "We couldn't contact Roblox to verify this username. Please try again in a moment.",
      });
    }

    if (!targetUserId) {
      return res.status(400).json({ success: false, error: 'Invalid Roblox username' });
    }
  } else {
    return res.status(400).json({ success: false, error: 'Username or user ID is required' });
  }

  if (targetUserId === null) {
    return res.status(400).json({ success: false, error: 'Invalid Roblox username' });
  }

  const targetId = targetUserId;

  if (actorId !== undefined && BigInt(targetId) === actorId) {
    return res.status(400).json({ success: false, error: 'You cannot ban yourself' });
  }

  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceGroupId_userId: {
        workspaceGroupId,
        userId: BigInt(targetId),
      },
    },
  });

  if (membership?.isAdmin) {
    return res
      .status(403)
      .json({ success: false, error: 'You cannot ban an admin from the workspace' });
  }

  const username = await getUsername(targetId);
  const actorUsername = actorId ? await getUsername(Number(actorId)) : null;

  await prisma.user.upsert({
    where: { userid: BigInt(targetId) },
    update: { username },
    create: {
      userid: BigInt(targetId),
      username,
      picture: getThumbnail(targetId),
    },
  });

  const ban = await prisma.$transaction(async (tx) => {
    const savedBan = await tx.workspaceBan.upsert({
      where: {
        workspaceGroupId_userId: {
          workspaceGroupId,
          userId: BigInt(targetId),
        },
      },
      update: {
        reason,
        bannedById: actorId ?? null,
      },
      create: {
        workspaceGroupId,
        userId: BigInt(targetId),
        bannedById: actorId ?? null,
        reason,
      },
    });

    const roles = await tx.role.findMany({
      where: {
        workspaceGroupId,
        members: { some: { userid: BigInt(targetId) } },
      },
      select: { id: true },
    });

    if (roles.length > 0) {
      await tx.user.update({
        where: { userid: BigInt(targetId) },
        data: {
          roles: {
            disconnect: roles.map((role) => ({ id: role.id })),
          },
        },
      });

      await tx.roleMember.deleteMany({
        where: {
          userId: BigInt(targetId),
          roleId: { in: roles.map((role) => role.id) },
        },
      });
    }

    await tx.departmentMember.deleteMany({
      where: {
        workspaceGroupId,
        userId: BigInt(targetId),
      },
    });

    await tx.workspaceMember.deleteMany({
      where: {
        workspaceGroupId,
        userId: BigInt(targetId),
      },
    });

    return savedBan;
  });

  await Promise.all([
    invalidateWorkspacePermissions(workspaceGroupId),
    invalidatePermissions(targetId, workspaceGroupId),
    invalidateWorkspaceBan(workspaceGroupId, targetId),
    invalidateUserWorkspaceCaches(targetId),
  ]);

  try {
    await logAudit(workspaceGroupId, actorId ?? null, 'settings.bans.create', `user:${targetId}`, {
      userId: targetId,
      username,
      reason,
    });
  } catch (e) {}

  return res.status(200).json({
    success: true,
    ban: {
      userId: targetId,
      username,
      picture: getThumbnail(targetId),
      reason: ban.reason,
      createdAt: ban.createdAt.toISOString(),
      bannedBy: actorId ? { userId: Number(actorId), username: actorUsername } : null,
    },
  });
}
