import cache from './cache';
import prisma from './database';

const BAN_CACHE_FRESH_FOR = 30;
const BAN_CACHE_STALE_FOR = 300;

function banCacheKey(workspaceGroupId: number, userId: bigint | number | string) {
  return `workspace:ban:${workspaceGroupId}:${userId.toString()}`;
}

function userProfileCacheKeys(userId: bigint | number | string) {
  return [`user:${userId}:profile`, `user:workspaces:${userId}`];
}

export async function isUserBanned(
  workspaceGroupId: number,
  userId: bigint | number | string,
): Promise<boolean> {
  const uid = BigInt(userId.toString());

  return cache.swr(
    banCacheKey(workspaceGroupId, uid),
    async () => {
      const ban = await prisma.workspaceBan.findUnique({
        where: {
          workspaceGroupId_userId: {
            workspaceGroupId,
            userId: uid,
          },
        },
        select: { id: true },
      });

      return Boolean(ban);
    },
    {
      freshFor: BAN_CACHE_FRESH_FOR,
      staleFor: BAN_CACHE_STALE_FOR,
    },
  );
}

export async function invalidateWorkspaceBan(
  workspaceGroupId: number,
  userId: bigint | number | string,
) {
  const uid = BigInt(userId.toString());

  await Promise.all([
    cache.del(banCacheKey(workspaceGroupId, uid)),
    ...userProfileCacheKeys(uid).map((key) => cache.del(key)),
  ]);
}

export async function invalidateUserWorkspaceCaches(userId: bigint | number | string) {
  const uid = BigInt(userId.toString());

  await Promise.all(userProfileCacheKeys(uid).map((key) => cache.del(key)));
}
