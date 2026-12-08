import { safeEqual } from '@/lib/security';
import { AuthenticatedRequest, AuthHandler, withAuth } from '@/lib/withAuth';
import * as cookie from 'cookie';
import type {
  NextApiRequest,
  NextApiResponse,
  NextApiHandler,
  GetServerSidePropsContext,
} from 'next';
import * as noblox from 'noblox.js';

import cache from './cache';
import { getConfig } from './configEngine';
import { validateCsrf } from './csrf';
import prisma from './database';
import { sendRankChangedEmail } from './emailEvents';
import { getSessionByToken } from './session';
import { getThumbnail } from './userinfoEngine';

const permissionsCache = new Map<string, { data: any; timestamp: number; generation: number }>();
const permissionGenerations = new Map<number, number>();
const PERMISSIONS_CACHE_DURATION = 120000;

function bumpWorkspaceGeneration(workspaceId: number): number {
  const generation = (permissionGenerations.get(workspaceId) ?? 0) + 1;
  permissionGenerations.set(workspaceId, generation);
  return generation;
}

export function invalidatePermissions(uid: bigint | number | string, workspaceId: number): void {
  bumpWorkspaceGeneration(workspaceId);
  permissionsCache.delete(`permissions_${uid}_${workspaceId}`);
}

export function invalidateWorkspacePermissions(workspaceId: number): void {
  bumpWorkspaceGeneration(workspaceId);
  const suffix = `_${workspaceId}`;
  for (const key of permissionsCache.keys()) {
    if (key.endsWith(suffix)) permissionsCache.delete(key);
  }
}

interface GroupCache {
  userRoleMap: Map<number, { robloxRoleId: number; username: string }>;
  builtAt: Date;
}

const groupCacheStore = new Map<number, GroupCache>();

type MiddlewareData = {
  handler: NextApiHandler;
  next: any;
  permissions: string;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function removeRoleFromUser(userid: bigint, roleId: string) {
  await prisma.user
    .update({
      where: { userid },
      data: { roles: { disconnect: { id: roleId } } },
    })
    .catch((err: any) =>
      console.error(`[update-group] Disconnect role ${roleId} from ${userid} failed:`, err),
    );
  await prisma.roleMember
    .deleteMany({ where: { roleId, userId: userid } })
    .catch((err: any) =>
      console.error(`[update-group] Delete RoleMember ${roleId}/${userid} failed:`, err),
    );
}

async function retryNobloxRequest<T>(
  fn: () => Promise<T>,
  maxRetries = 5,
  initialDelay = 1000,
): Promise<T> {
  let lastError: any;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        const delayMs = initialDelay * Math.pow(2, attempt - 1);
        console.log(
          `[retryNobloxRequest] Retrying after ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})`,
        );
        await delay(delayMs);
      }

      return await fn();
    } catch (error: any) {
      lastError = error;
      // prevent rate limited requests from failing immediately (hopefully)
      const isRateLimitError =
        error?.statusCode === 429 ||
        error?.statusCode === 401 ||
        (error?.message && error.message.toLowerCase().includes('too many requests'));

      if (isRateLimitError && attempt < maxRetries - 1) {
        console.log(
          `[retryNobloxRequest] Rate limit hit, will retry (attempt ${attempt + 1}/${maxRetries})`,
        );
        continue;
      }

      if (!isRateLimitError || attempt === maxRetries - 1) {
        throw error;
      }
    }
  }

  throw lastError;
}

async function buildGroupCache(
  groupID: number,
  ranks: noblox.Role[],
): Promise<Map<number, { robloxRoleId: number; username: string; picture: string }>> {
  const internalMap = new Map<
    number,
    { robloxRoleId: number; username: string; picture: string; _rank: number }
  >();

  const trackedRanks = ranks.filter((r) => r.rank !== 0);
  const apiKey = await getConfig('roblox_opencloud', groupID);

  for (const rank of trackedRanks) {
    let pageToken: string | undefined;

    do {
      await delay(250);

      const params = new URLSearchParams({
        maxPageSize: '100',
        filter: `role == 'groups/${groupID}/roles/${rank.id}'`,
      });
      if (pageToken) params.set('pageToken', pageToken);

      let response: Response;
      try {
        response = await retryNobloxRequest(() =>
          fetch(
            `https://apis.roblox.com/cloud/v2/groups/${groupID}/memberships?${params.toString()}`,
            {
              headers: {
                'x-api-key': apiKey.key,
              },
            },
          ).then((r) => {
            if (!r.ok) {
              const err: any = new Error(`Group memberships API returned ${r.status}`);
              err.statusCode = r.status;
              throw err;
            }
            return r;
          }),
        );
      } catch (err: any) {
        const msg: string = err?.message ?? '';
        if (
          err?.statusCode === 401 ||
          err?.statusCode === 403 ||
          msg.toLowerCase().includes('unauthorized') ||
          msg.toLowerCase().includes('forbidden')
        ) {
          throw new Error(
            `Auth failure fetching memberships for role ${rank.id} — API key may be invalid or expired: ${msg}`,
          );
        }
        console.warn(`[buildGroupCache] Failed to fetch memberships for role ${rank.id}:`, err);
        break;
      }

      const body = (await response.json()) as {
        groupMemberships: Array<{
          path: string;
          user: string;
          role: string;
        }>;
        nextPageToken?: string;
      };

      for (const membership of body.groupMemberships ?? []) {
        const userId = Number(membership.user?.split('/')[1]);
        if (!userId) continue;
        const existing = internalMap.get(userId);
        if (!existing || rank.rank > existing._rank) {
          internalMap.set(userId, {
            robloxRoleId: rank.id,
            username: '',
            picture: '',
            _rank: rank.rank,
          });
        }
      }

      pageToken = body.nextPageToken;
    } while (pageToken);
  }

  const userIds = Array.from(internalMap.keys());
  const bulkBatchSize = 100;

  for (let i = 0; i < userIds.length; i += bulkBatchSize) {
    const batch = userIds.slice(i, i + bulkBatchSize);

    await delay(300);

    try {
      const response = await retryNobloxRequest(() =>
        fetch('https://users.roblox.com/v1/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userIds: batch, excludeBannedUsers: false }),
        }).then((r) => {
          if (!r.ok) {
            const err: any = new Error(`Users API returned ${r.status}`);
            err.statusCode = r.status;
            throw err;
          }
          return r.json() as Promise<{
            data: Array<{ id: number; name: string }>;
          }>;
        }),
      );

      for (const user of response.data) {
        const entry = internalMap.get(user.id);
        if (entry) internalMap.set(user.id, { ...entry, username: user.name });
      }
    } catch (err) {
      console.warn(`[buildGroupCache] Bulk username fetch failed for batch at ${i}:`, err);
    }

    await delay(200);

    try {
      const ids = batch.join(',');
      const response = await retryNobloxRequest(() =>
        fetch(
          `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${ids}&size=180x180&format=Png&isCircular=false`,
        ).then((r) => {
          if (!r.ok) {
            const err: any = new Error(`Thumbnails API returned ${r.status}`);
            err.statusCode = r.status;
            throw err;
          }
          return r.json() as Promise<{
            data: Array<{
              targetId: number;
              state: string;
              imageUrl: string;
            }>;
          }>;
        }),
      );

      for (const item of response.data) {
        if (item.state !== 'Completed' || !item.imageUrl) continue;
        const entry = internalMap.get(item.targetId);
        if (entry) internalMap.set(item.targetId, { ...entry, picture: item.imageUrl });
      }
    } catch (err) {
      console.warn(`[buildGroupCache] Bulk avatar fetch failed for batch at ${i}:`, err);
    }
  }

  const userRoleMap = new Map<
    number,
    { robloxRoleId: number; username: string; picture: string }
  >();
  for (const [userId, { robloxRoleId, username, picture }] of internalMap) {
    userRoleMap.set(userId, { robloxRoleId, username, picture });
  }

  groupCacheStore.set(groupID, { userRoleMap, builtAt: new Date() });
  return userRoleMap;
}

export function withPermissionCheck(handler: AuthHandler, permission?: string | string[]) {
  return withAuth(async (req: AuthenticatedRequest, res: NextApiResponse) => {
    if (!validateCsrf(req, res)) {
      return res.status(403).json({
        success: false,
        error: 'CSRF validation failed. Invalid origin or referer.',
      });
    }

    const uid = req.auth.userId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const PLANETARY_CLOUD_URL = process.env.PLANETARY_CLOUD_URL;
    const PLANETARY_CLOUD_SERVICE_KEY = process.env.PLANETARY_CLOUD_SERVICE_KEY;
    const serviceKey = req.headers['x-planetary-cloud-service-key'];
    if (
      PLANETARY_CLOUD_URL &&
      PLANETARY_CLOUD_SERVICE_KEY &&
      typeof serviceKey === 'string' &&
      safeEqual(serviceKey, PLANETARY_CLOUD_SERVICE_KEY)
    ) {
      return handler(req, res);
    }

    if (!req.query.id)
      return res.status(400).json({ success: false, error: 'Missing required fields' });

    const workspaceId = parseInt(req.query.id as string);
    const cacheKey = `permissions_${uid}_${workspaceId}`;
    const now = Date.now();
    const generation = permissionGenerations.get(workspaceId) ?? 0;
    const cached = permissionsCache.get(cacheKey);

    if (
      cached &&
      cached.generation === generation &&
      now - cached.timestamp < PERMISSIONS_CACHE_DURATION
    ) {
      const cachedData = cached.data;
      if (cachedData.banned)
        return res.status(403).json({ success: false, error: 'Banned from this workspace' });
      if (cachedData.isAdmin) return handler(req, res);
      if (!permission) return handler(req, res);
      const permissions = Array.isArray(permission) ? permission : [permission];
      if (permissions.some((perm) => cachedData.permissions?.includes(perm)))
        return handler(req, res);
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const user = await prisma.user.findFirst({
      where: { userid: uid },
      include: {
        roles: { where: { workspaceGroupId: workspaceId } },
        workspaceMemberships: { where: { workspaceGroupId: workspaceId } },
        workspaceBans: { where: { workspaceGroupId: workspaceId }, select: { id: true } },
      },
    });
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const banned = user.workspaceBans.length > 0;
    if (banned)
      return res.status(403).json({ success: false, error: 'Banned from this workspace' });

    // Stale roles must not recreate membership; an existing workspaceMember is required.
    const membership = user.workspaceMemberships[0];
    if (!membership) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const isAdmin = membership.isAdmin || false;
    const userrole = user.roles[0];

    // A role change during this lookup invalidated the cache; do not republish stale data.
    if ((permissionGenerations.get(workspaceId) ?? 0) === generation) {
      permissionsCache.set(cacheKey, {
        data: { permissions: userrole?.permissions || [], isAdmin, banned },
        timestamp: now,
        generation,
      });
    }

    if (isAdmin) return handler(req, res);
    if (!permission) return handler(req, res);
    if (!userrole) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const permissions = Array.isArray(permission) ? permission : [permission];
    if (permissions.some((perm) => userrole?.permissions?.includes(perm))) return handler(req, res);
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  });
}

export function withPermissionCheckSsr(
  handler: (context: GetServerSidePropsContext) => Promise<any>,
  permission?: string | string[],
) {
  return async (context: GetServerSidePropsContext) => {
    const { req, res, query } = context;

    // Read session token from cookie
    const cookies = cookie.parse(req.headers.cookie || '');
    const token = cookies.session_token;
    if (!token) return { redirect: { destination: '/login', permanent: false } };

    const session = await getSessionByToken(token);
    if (!session) return { redirect: { destination: '/login', permanent: false } };

    const uid = session.userId;

    (req as any).auth = { userId: uid, token };

    const PLANETARY_CLOUD_URL = process.env.PLANETARY_CLOUD_URL;
    const PLANETARY_CLOUD_SERVICE_KEY = process.env.PLANETARY_CLOUD_SERVICE_KEY;
    const serviceKey = req.headers['x-planetary-cloud-service-key'];
    if (
      PLANETARY_CLOUD_URL &&
      PLANETARY_CLOUD_SERVICE_KEY &&
      uid &&
      typeof serviceKey === 'string' &&
      safeEqual(serviceKey, PLANETARY_CLOUD_SERVICE_KEY)
    ) {
      return handler(context);
    }

    if (!query.id) return { redirect: { destination: '/', permanent: false } };

    const workspaceId = parseInt(query.id as string);
    const cacheKey = `permissions_${uid}_${workspaceId}`;
    const now = Date.now();
    const generation = permissionGenerations.get(workspaceId) ?? 0;
    const cached = permissionsCache.get(cacheKey);

    if (
      cached &&
      cached.generation === generation &&
      now - cached.timestamp < PERMISSIONS_CACHE_DURATION
    ) {
      const cachedData = cached.data;
      if (cachedData.banned) return { redirect: { destination: '/', permanent: false } };
      if (cachedData.isAdmin) return handler(context);
      if (!permission) return handler(context);
      const permissions = Array.isArray(permission) ? permission : [permission];
      if (permissions.some((perm) => cachedData.permissions?.includes(perm)))
        return handler(context);
      return { redirect: { destination: '/', permanent: false } };
    }

    const user = await prisma.user.findFirst({
      where: { userid: uid },
      include: {
        roles: { where: { workspaceGroupId: workspaceId } },
        workspaceMemberships: { where: { workspaceGroupId: workspaceId } },
        workspaceBans: { where: { workspaceGroupId: workspaceId }, select: { id: true } },
      },
    });
    if (!user) return { redirect: { destination: '/', permanent: false } };

    if (user.workspaceBans.length > 0) {
      return { redirect: { destination: '/', permanent: false } };
    }

    // Stale roles must not recreate membership; an existing workspaceMember is required.
    const membership = user.workspaceMemberships[0];
    if (!membership) return { redirect: { destination: '/', permanent: false } };

    const isAdmin = membership.isAdmin || false;
    const userrole = user.roles[0];

    if ((permissionGenerations.get(workspaceId) ?? 0) === generation) {
      permissionsCache.set(cacheKey, {
        data: { permissions: userrole?.permissions || [], isAdmin, banned: false },
        timestamp: now,
        generation,
      });
    }

    if (isAdmin) return handler(context);
    if (!permission) return handler(context);
    if (!userrole) return { redirect: { destination: '/', permanent: false } };

    const permissions = Array.isArray(permission) ? permission : [permission];
    const hasPermission = user.roles.some((role) =>
      permissions.some((perm) => role.permissions.includes(perm)),
    );
    if (!hasPermission) return { redirect: { destination: '/', permanent: false } };

    return handler(context);
  };
}

export async function checkGroupRoles(groupID: number) {
  try {
    if (!Number.isSafeInteger(groupID) || groupID <= 0) {
      throw new Error(`Invalid groupID: ${groupID}`);
    }
    const safeGroupId = String(groupID);
    const encGID = encodeURIComponent(safeGroupId);

    console.log(`[update-group] Starting sync for group ${safeGroupId}`);
    const apiKey = await getConfig('roblox_opencloud', groupID);
    if (!apiKey?.key) {
      console.log(`No Roblox Open Cloud API key configured for workspace/group ${groupID}`);
      return;
    }
    let successful = true;

    try {
      const logoUrl = new URL('https://thumbnails.roblox.com/v1/groups/icons');
      logoUrl.searchParams.set('groupIds', safeGroupId);
      logoUrl.searchParams.set('size', '420x420');
      logoUrl.searchParams.set('format', 'Png');

      const groupUrl = new URL(`https://apis.roblox.com/cloud/v2/groups/${encGID}`);
      const [logoRes, groupRes] = await Promise.all([
        fetch(logoUrl.toString())
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(groupUrl.toString(), {
          headers: { 'x-api-key': apiKey.key },
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const logo = logoRes?.data?.[0]?.imageUrl ?? null;
      const group = groupRes ? { name: groupRes.displayName } : null;
      console.log(
        `[update-group] Fetched group info for ${groupID} - logo: ${!!logo}, group: ${!!group}`,
      );
      if (logo || group) {
        await prisma.workspace.update({
          where: { groupId: groupID },
          data: {
            ...(group && { groupName: group.name }),
            ...(logo && { groupLogo: logo }),
            lastSynced: new Date(),
          },
        });
        console.log(`[update-group] Updated group info cache for ${groupID}`);
      }
    } catch (err) {
      console.error(`[update-group] Failed to update group info cache:`, err);
      await prisma.workspace.update({
        where: {
          groupId: groupID,
        },
        data: {
          lastSyncedSuccessful: false,
        },
      });
    }

    try {
      const ownerRoles = await prisma.role.findMany({
        where: { workspaceGroupId: groupID, isOwnerRole: true },
        include: { members: true },
      });

      for (const ownerRole of ownerRoles) {
        console.log(
          `[update-group] Migrating ${ownerRole.members.length} users from owner role ${ownerRole.id}`,
        );

        let availableRoles = await prisma.role.findMany({
          where: { workspaceGroupId: groupID, id: { not: ownerRole.id } },
        });

        if (availableRoles.length === 0) {
          const fallback = await prisma.role.create({
            data: {
              workspaceGroupId: groupID,
              name: 'Default',
              permissions: [],
              groupRoles: [],
              isOwnerRole: false,
            },
          });
          availableRoles = [fallback];
          console.log(`[update-group] Created default fallback role for group ${groupID}`);
        }

        await Promise.allSettled(
          ownerRole.members.map((member) =>
            prisma.workspaceMember.upsert({
              where: {
                workspaceGroupId_userId: {
                  workspaceGroupId: groupID,
                  userId: member.userid,
                },
              },
              update: { isAdmin: true },
              create: {
                workspaceGroupId: groupID,
                userId: member.userid,
                joinDate: new Date(),
                isAdmin: true,
              },
            }),
          ),
        );

        for (const member of ownerRole.members) {
          let targetRole = availableRoles[0];

          const userRank = await prisma.rank
            .findFirst({
              where: { userId: member.userid, workspaceGroupId: groupID },
            })
            .catch(() => null);

          if (userRank) {
            const rankId = Number(userRank.rankId);
            const matched = await retryNobloxRequest(() => noblox.getRole(groupID, rankId))
              .then((info) =>
                availableRoles.find((r) => (r.groupRoles ?? []).map(Number).includes(info.id)),
              )
              .catch(() => null);
            if (matched) targetRole = matched;
          }

          await prisma.user
            .update({
              where: { userid: member.userid },
              data: {
                roles: {
                  disconnect: { id: ownerRole.id },
                  connect: { id: targetRole.id },
                },
              },
            })
            .catch((err) =>
              console.error(`[update-group] Role swap failed for ${member.userid}:`, err),
            );
        }

        await prisma.role
          .delete({ where: { id: ownerRole.id } })
          .catch((err) =>
            console.error(`[update-group] Failed to delete owner role ${ownerRole.id}:`, err),
          );
      }

      if (ownerRoles.length > 0) {
        console.log(
          `[update-group] Migrated ${ownerRoles.length} owner roles to isAdmin for group ${groupID}`,
        );
      }
    } catch (err) {
      console.error(`[update-group] Failed to migrate owner roles:`, err);
      successful = false;
    }
    const rolesUrl = new URL(`https://apis.roblox.com/cloud/v2/groups/${encGID}/roles`);
    rolesUrl.searchParams.set('maxPageSize', '100');

    const rss: { id: number; rank: number; name: string }[] = [];
    let pageToken: string | undefined;

    do {
      if (pageToken) {
        rolesUrl.searchParams.set('pageToken', pageToken);
      } else {
        rolesUrl.searchParams.delete('pageToken');
      }

      const body = await retryNobloxRequest(async () => {
        const response = await fetch(rolesUrl.toString(), {
          headers: { 'x-api-key': apiKey.key },
        });

        if (!response.ok) {
          const error: any = new Error(`Roles API returned ${response.status}`);
          error.statusCode = response.status;
          throw error;
        }

        return response.json() as Promise<{
          groupRoles: Array<{
            id: string;
            rank: number;
            displayName: string;
          }>;
          nextPageToken?: string;
        }>;
      });

      if (!Array.isArray(body.groupRoles)) {
        throw new Error(`Invalid roles response for group ${groupID}; aborting sync`);
      }

      rss.push(
        ...body.groupRoles.map((role) => ({
          id: Number(role.id),
          rank: role.rank,
          name: role.displayName,
        })),
      );

      pageToken = body.nextPageToken || undefined;
    } while (pageToken);

    if (rss.length === 0) {
      throw new Error(`No roles returned for group ${groupID}; aborting sync`);
    }

    if (!rss) {
      console.log(`[update-group] No roles found for group ${groupID}, aborting.`);
      return;
    }

    const existingRoles = await prisma.role.findMany({
      where: {
        workspaceGroupId: groupID,
        isOwnerRole: false,
      },
      include: {
        members: true,
      },
    });

    await prisma.$transaction(async (tx) => {
      for (const role of existingRoles) {
        for (const member of role.members) {
          await tx.user.update({
            where: {
              userid: member.userid,
            },
            data: {
              roles: {
                disconnect: {
                  id: role.id,
                },
              },
            },
          });
        }

        await tx.roleMember.deleteMany({
          where: {
            roleId: role.id,
          },
        });
      }

      await tx.role.deleteMany({
        where: {
          workspaceGroupId: groupID,
          isOwnerRole: false,
        },
      });

      for (const [index, groupRole] of rss
        .filter((role) => role.name !== 'Guest')
        .sort((a, b) => a.rank - b.rank)
        .entries()) {
        await tx.role.create({
          data: {
            workspaceGroupId: groupID,
            name: groupRole.name,
            groupRoles: [BigInt(groupRole.id)],
            permissions: [],
            position: index,
            isOwnerRole: false,
          },
        });
      }
    });

    const [rs, config] = await Promise.all([
      prisma.role
        .findMany({
          where: { workspaceGroupId: groupID },
        })
        .catch((err) => {
          console.error(`[update-group] Failed to fetch workspace roles:`, err);
          return [] as Awaited<ReturnType<typeof prisma.role.findMany>>;
        }),
      getConfig('activity', groupID).catch(() => null),
    ]);

    const minTrackedRole = config?.role ?? 0;
    const trackedRanks = rss.filter((r) => r.rank >= minTrackedRole);

    console.log(
      `[update-group] Processing ${trackedRanks.length} tracked ranks for group ${groupID}`,
    );

    groupCacheStore.delete(groupID);
    const userRoleMap = await buildGroupCache(groupID, trackedRanks).catch(() => {
      successful = false;
      return new Map<number, { robloxRoleId: number; username: string }>();
    });
    const [usersWithRoles, allRoleMembers] = await Promise.all([
      prisma.user.findMany({
        where: { roles: { some: { workspaceGroupId: groupID } } },
        include: {
          roles: { where: { workspaceGroupId: groupID } },
          ranks: { where: { workspaceGroupId: groupID } },
          workspaceMemberships: { where: { workspaceGroupId: groupID } },
        },
      }),
      prisma.roleMember.findMany({
        where: { role: { workspaceGroupId: groupID } },
      }),
    ]);

    const roleMemberIndex = new Map<string, (typeof allRoleMembers)[number]>();
    for (const rm of allRoleMembers) {
      roleMemberIndex.set(`${rm.roleId}:${rm.userId}`, rm);
    }

    const usersInDbIndex = new Map(usersWithRoles.map((u) => [Number(u.userid), u]));

    const existingMemberIds = new Set(
      (
        await prisma.workspaceMember.findMany({
          where: { workspaceGroupId: groupID },
          select: { userId: true },
        })
      ).map((member) => Number(member.userId)),
    );

    console.log(
      `[update-group] Loaded ${usersWithRoles.length} users and ${allRoleMembers.length} role memberships from DB`,
    );

    for (const [userId, { robloxRoleId, username }] of userRoleMap.entries()) {
      try {
        const workspaceRole = rs.find((r) =>
          (r.groupRoles ?? []).map(Number).includes(robloxRoleId),
        );
        if (!workspaceRole || workspaceRole.isOwnerRole) continue;

        if (!existingMemberIds.has(userId)) continue;

        const userInDb = usersInDbIndex.get(userId);
        const otherRoles = (userInDb?.roles ?? [])
          .filter((role) => role.id !== workspaceRole.id)
          .map((role) => ({ id: role.id }));

        console.log(
          `[update-group] Setting role "${workspaceRole.name}" for user ${userId} (RID: ${robloxRoleId})`,
        );

        await prisma.user
          .upsert({
            where: { userid: BigInt(userId) },
            create: {
              userid: BigInt(userId),
              username,
              picture: getThumbnail(userId),
              roles: { connect: { id: workspaceRole.id } },
            },
            update: {
              username,
              roles: {
                disconnect: otherRoles,
                connect: { id: workspaceRole.id },
              },
            },
          })
          .catch((err) => {
            console.error(`[update-group] Upsert failed for ${userId}:`, err);
            successful = false;
          });

        await prisma.workspaceMember
          .upsert({
            where: {
              workspaceGroupId_userId: {
                workspaceGroupId: groupID,
                userId: BigInt(userId),
              },
            },
            update: {},
            create: {
              workspaceGroupId: groupID,
              userId: BigInt(userId),
              joinDate: new Date(),
            },
          })
          .catch((err) => {
            console.error(`[update-group] WorkspaceMember upsert failed for ${userId}:`, err);
            successful = false;
          });

        await prisma.rank
          .upsert({
            where: {
              userId_workspaceGroupId: {
                userId: BigInt(userId),
                workspaceGroupId: groupID,
              },
            },
            update: { rankId: BigInt(robloxRoleId) },
            create: {
              userId: BigInt(userId),
              workspaceGroupId: groupID,
              rankId: BigInt(robloxRoleId),
            },
          })
          .catch((err) => {
            console.error(`[update-group] Rank upsert failed for ${userId}:`, err);
            successful = false;
          });
      } catch (err) {
        console.error(`[update-group] Error processing user ${userId}:`, err);
        successful = false;
      }
    }

    console.log(`[update-group] Starting role cleanup for group ${groupID}`);

    for (const user of usersWithRoles) {
      const membership = user.workspaceMemberships[0];
      if (membership?.isAdmin) {
        console.log(`[update-group] Skipping admin ${user.userid}`);
        continue;
      }

      const userId = Number(user.userid);
      const userRankData = userRoleMap.get(userId);

      if (userRankData) {
        await prisma.rank
          .upsert({
            where: {
              userId_workspaceGroupId: {
                userId: user.userid,
                workspaceGroupId: groupID,
              },
            },
            update: { rankId: BigInt(userRankData.robloxRoleId) },
            create: {
              userId: user.userid,
              workspaceGroupId: groupID,
              rankId: BigInt(userRankData.robloxRoleId),
            },
          })
          .catch((err) => {
            console.error(`[update-group] Rank update failed for ${user.userid}:`, err);
            successful = false;
          });
      }

      for (const userRole of user.roles) {
        if (userRole.isOwnerRole) continue;
        if (userRole.groupRoles === null || userRole.groupRoles === undefined) continue;

        const rm = roleMemberIndex.get(`${userRole.id}:${user.userid}`);
        const isManual = rm?.manuallyAdded ?? false;

        if (!userRankData) {
          if (isManual) {
            console.log(
              `[update-group] Keeping manual role "${userRole.name}" for absent user ${user.userid}`,
            );
            continue;
          }
          console.log(
            `[update-group] Removing auto role "${userRole.name}" from absent user ${user.userid}`,
          );
          await removeRoleFromUser(user.userid, userRole.id);
          continue;
        }

        if (userRole.groupRoles.length === 0) {
          if (isManual) continue;
          console.log(
            `[update-group] Removing unconfigured role "${userRole.name}" from ${user.userid}`,
          );
          await removeRoleFromUser(user.userid, userRole.id);
          continue;
        }

        const groupRoleIds = userRole.groupRoles.map((id: any) => Number(id));
        const qualifies = groupRoleIds.includes(userRankData.robloxRoleId);

        if (!qualifies) {
          if (isManual) {
            console.log(
              `[update-group] Keeping manual role "${userRole.name}" for ${user.userid} despite rank change`,
            );
            continue;
          }
          console.log(
            `[update-group] Removing role "${userRole.name}" from ${user.userid} — rank ${userRankData.robloxRoleId} not in [${groupRoleIds.join(', ')}]`,
          );
          await removeRoleFromUser(user.userid, userRole.id);

          const remainingValid = user.roles.filter(
            (r) =>
              !r.isOwnerRole && r.groupRoles && r.groupRoles.length > 0 && r.id !== userRole.id,
          );
          if (remainingValid.length === 0) {
            console.log(
              `[update-group] No valid roles left for ${user.userid} — clearing department memberships`,
            );
            await prisma.departmentMember
              .deleteMany({
                where: { workspaceGroupId: groupID, userId: user.userid },
              })
              .catch((err) => {
                console.error(`[update-group] Dept cleanup failed for ${user.userid}:`, err);
                successful = false;
              });
          }
        }
      }
    }

    console.log(`[update-group] ${successful ? 'Completed' : 'Failed'} sync for group ${groupID}`);

    await prisma.workspace.update({
      where: {
        groupId: groupID,
      },
      data: {
        lastSyncedSuccessful: successful,
      },
    });

    return await prisma.role.findMany({
      where: {
        workspaceGroupId: groupID,
      },
      orderBy: {
        position: 'asc',
      },
    });
  } catch (err) {
    console.error(`[update-group] Fatal error syncing group ${groupID}:`, err);
    await prisma.workspace.update({
      where: {
        groupId: groupID,
      },
      data: {
        lastSyncedSuccessful: false,
      },
    });
    throw err;
  }
}

export async function syncGroupMembers(groupID: number): Promise<{
  added: number;
  updated: number;
  checked: number;
}> {
  if (!Number.isSafeInteger(groupID) || groupID <= 0) {
    throw new Error(`Invalid groupID: ${groupID}`);
  }

  const roles = await prisma.role.findMany({
    where: { workspaceGroupId: groupID, isOwnerRole: false },
    include: { members: { select: { userid: true } } },
  });

  const mappedRoleIds = new Set<number>();
  const orbitRoleByRobloxId = new Map<number, (typeof roles)[number]>();
  for (const role of roles) {
    for (const groupRoleId of role.groupRoles ?? []) {
      const id = Number(groupRoleId);
      if (!Number.isFinite(id)) continue;
      mappedRoleIds.add(id);
      orbitRoleByRobloxId.set(id, role);
    }
  }

  if (mappedRoleIds.size === 0) {
    throw new Error('No roles have Roblox ranks mapped. Map group ranks on a role first.');
  }

  const robloxRoles = await noblox.getRoles(groupID);
  const trackedRanks = robloxRoles.filter(
    (role) => role.rank !== 0 && mappedRoleIds.has(Number(role.id)),
  );

  if (trackedRanks.length === 0) {
    throw new Error('Mapped Roblox ranks could not be found on this group.');
  }

  const userRoleMap = await buildGroupCache(groupID, trackedRanks);
  const bannedIds = new Set(
    (
      await prisma.workspaceBan.findMany({
        where: { workspaceGroupId: groupID },
        select: { userId: true },
      })
    ).map((ban) => Number(ban.userId)),
  );
  let added = 0;
  let updated = 0;

  for (const [userId, { robloxRoleId, username, picture }] of userRoleMap.entries()) {
    if (bannedIds.has(userId)) continue;

    const workspaceRole = orbitRoleByRobloxId.get(robloxRoleId);
    if (!workspaceRole) continue;

    const existing = await prisma.user.findUnique({
      where: { userid: BigInt(userId) },
      include: {
        roles: { where: { workspaceGroupId: groupID } },
        workspaceMemberships: { where: { workspaceGroupId: groupID } },
      },
    });

    const alreadyHasRole = existing?.roles.some((role) => role.id === workspaceRole.id);
    const otherRoles = (existing?.roles ?? [])
      .filter((role) => role.id !== workspaceRole.id)
      .map((role) => ({ id: role.id }));

    await prisma.user.upsert({
      where: { userid: BigInt(userId) },
      create: {
        userid: BigInt(userId),
        username: username || `User ${userId}`,
        picture: picture || getThumbnail(userId),
        roles: { connect: { id: workspaceRole.id } },
      },
      update: {
        username: username || existing?.username || `User ${userId}`,
        picture: picture || existing?.picture || getThumbnail(userId),
        roles: {
          disconnect: otherRoles,
          connect: { id: workspaceRole.id },
        },
      },
    });

    await prisma.workspaceMember.upsert({
      where: {
        workspaceGroupId_userId: {
          workspaceGroupId: groupID,
          userId: BigInt(userId),
        },
      },
      update: {},
      create: {
        workspaceGroupId: groupID,
        userId: BigInt(userId),
        joinDate: new Date(),
      },
    });

    await prisma.rank.upsert({
      where: {
        userId_workspaceGroupId: {
          userId: BigInt(userId),
          workspaceGroupId: groupID,
        },
      },
      update: { rankId: BigInt(robloxRoleId) },
      create: {
        userId: BigInt(userId),
        workspaceGroupId: groupID,
        rankId: BigInt(robloxRoleId),
      },
    });

    if (!existing) added += 1;
    else if (!alreadyHasRole || otherRoles.length > 0) updated += 1;
  }

  invalidateWorkspacePermissions(groupID);

  await prisma.workspace.update({
    where: { groupId: groupID },
    data: { lastSynced: new Date(), lastSyncedSuccessful: true },
  });

  return { added, updated, checked: userRoleMap.size };
}

export async function checkSpecificUser(userID: number | bigint) {
  const ws = await prisma.workspace.findMany({});
  const bannedWorkspaces = new Set(
    (
      await prisma.workspaceBan.findMany({
        where: { userId: BigInt(userID) },
        select: { workspaceGroupId: true },
      })
    ).map((ban) => ban.workspaceGroupId),
  );
  for (const w of ws) {
    if (bannedWorkspaces.has(w.groupId)) continue;

    await delay(500); // Delay between workspace checks

    const rankId = await retryNobloxRequest(() =>
      noblox.getRankInGroup(w.groupId, Number(userID)),
    ).catch(() => null);
    await prisma.rank.upsert({
      where: {
        userId_workspaceGroupId: {
          userId: BigInt(userID),
          workspaceGroupId: w.groupId,
        },
      },
      update: {
        rankId: BigInt(rankId || 0),
      },
      create: {
        userId: BigInt(userID),
        workspaceGroupId: w.groupId,
        rankId: BigInt(rankId || 0),
      },
    });

    if (!rankId) continue;

    await delay(300);
    const rankInfo = await retryNobloxRequest(() => noblox.getRole(w.groupId, rankId)).catch(
      () => null,
    );
    if (!rankInfo) continue;
    const rank = rankInfo.id;

    if (!rank) continue;
    const role = await prisma.role.findFirst({
      where: {
        workspaceGroupId: w.groupId,
        groupRoles: {
          hasSome: [rank],
        },
      },
    });
    if (!role) continue;
    const user = await prisma.user.findFirst({
      where: {
        userid: BigInt(userID),
      },
      include: {
        roles: {
          where: {
            workspaceGroupId: w.groupId,
          },
        },
      },
    });
    if (!user) continue;
    if (user.roles.length) {
      if (user.roles[0].isOwnerRole) {
        console.log(
          `[update-group] Skipping role update for user ${userID} - they have an owner role`,
        );
        continue;
      }
      await prisma.user.update({
        where: {
          userid: BigInt(userID),
        },
        data: {
          roles: {
            disconnect: {
              id: user.roles[0].id,
            },
          },
        },
      });
    }
    if (role.isOwnerRole) {
      console.log(`[update-group] Skipping assignment of owner role ${role.id} to user ${userID}`);
      continue;
    }
    const previousRole = user.roles[0] ?? null;
    await prisma.user.update({
      where: {
        userid: BigInt(userID),
      },
      data: {
        roles: {
          connect: {
            id: role.id,
          },
        },
      },
    });

    if (previousRole?.id !== role.id) {
      await sendRankChangedEmail(BigInt(userID), {
        workspaceGroupId: w.groupId,
        previousRoleName: previousRole?.name ?? null,
        newRoleName: role.name,
      });
    }
    await prisma.workspaceMember
      .upsert({
        where: {
          workspaceGroupId_userId: {
            workspaceGroupId: w.groupId,
            userId: BigInt(userID),
          },
        },
        update: {},
        create: {
          workspaceGroupId: w.groupId,
          userId: BigInt(userID),
          joinDate: new Date(),
        },
      })
      .catch((err: any) =>
        console.error(
          `[update-group] WorkspaceMember upsert failed for ${userID} in ${w.groupId}:`,
          err,
        ),
      );
  }
  const workspaces = await prisma.workspace.findMany({
    where: {
      members: {
        some: {
          userId: userID,
        },
      },
    },
  });

  return workspaces;
}

const ROLE_SYNC_THROTTLE_SECONDS = 3600;

export async function checkUserRolesOnLogin(userID: number | bigint): Promise<void> {
  try {
    const throttleKey = `roles:newsync:${userID}`;
    const alreadyRan = await cache.has(throttleKey);
    if (alreadyRan) {
      return;
    }

    await checkSpecificUser(userID);

    const invalidations = await Promise.allSettled([
      cache.del(`user:workspaces:${userID}`),
      cache.del(`user:${userID}:workspaces`),
      cache.del(`user:${userID}:profile`),
      cache.del(`login:user:${userID}`),
    ]);
    if (invalidations.some((result) => result.status === 'rejected')) {
      console.error(`[update-group] Cache invalidation failed for ${userID}`);
      return;
    }
    await cache.set(throttleKey, true, ROLE_SYNC_THROTTLE_SECONDS);
  } catch (err) {
    console.error(`[update-group] Role sync on login failed for ${userID}:`, err);
  }
}
