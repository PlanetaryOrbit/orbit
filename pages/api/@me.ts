import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import cache from '@/utils/cache';
import prisma from '@/utils/database';
import { getUsername, getThumbnail, getDisplayName } from '@/utils/userinfoEngine';
import type { NextApiResponse } from 'next';

type User = {
  userId: bigint;
  username: string;
  canMakeWorkspace: boolean;
  displayname: string;
  thumbnail: string;
  registered: boolean;
  isFirstLogin: boolean;
  hasPassword?: boolean;
  birthdayDay?: number | null;
  birthdayMonth?: number | null;

  discordUser?: {
    discordUserId: string;
    username: string;
    avatar: string | null;
  } | null;

  googleUser?: {
    username: string;
    avatar: string | null;
    email: string | null;
  } | null;
};

type Data = {
  success: boolean;
  error?: string;
  user?: User;
  workspaces?: {
    groupId: number;
    groupThumbnail: string;
    groupName: string;
  }[];
};

export default withAuth(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  const userId = req.auth.session?.userId!;

  const response = await cache.swr<Data>(
    `user:${userId}:profile`,
    async () => {
      const robloxKey = `roblox:user:${userId}`;

      let roblox = await cache.get<{
        username: string;
        displayname: string;
        thumbnail: string;
      }>(robloxKey);

      if (!roblox) {
        const [username, displayname, thumbnail] = await Promise.all([
          getUsername(userId),
          getDisplayName(userId),
          Promise.resolve(getThumbnail(userId)),
        ]);

        roblox = {
          username,
          displayname,
          thumbnail,
        };

        await cache.set(robloxKey, roblox, 60 * 30);
      }

      const dbuser = await prisma.user.findUnique({
        where: {
          userid: userId,
        },

        select: {
          isOwner: true,
          registered: true,
          birthdayDay: true,
          birthdayMonth: true,
          isFirstLogin: true,

          info: {
            select: {
              passwordhash: true,
            },
          },

          discordUser: {
            select: {
              discordUserId: true,
              username: true,
              avatar: true,
            },
          },

          googleUser: {
            select: {
              username: true,
              avatar: true,
              email: true,
            },
          },

          roles: {
            select: {
              workspaceGroupId: true,
            },
          },

          workspaceMemberships: {
            select: {
              workspaceGroupId: true,
            },
          },

          workspaceBans: {
            select: {
              workspaceGroupId: true,
            },
          },
        },
      });

      const bannedWorkspaceIds = new Set(
        dbuser?.workspaceBans.map((ban) => ban.workspaceGroupId) ?? [],
      );

      const ids = [
        ...new Set([
          ...(dbuser?.roles.map((role) => role.workspaceGroupId) ?? []),
          ...(dbuser?.workspaceMemberships.map((membership) => membership.workspaceGroupId) ?? []),
        ]),
      ].filter((id) => !bannedWorkspaceIds.has(id));

      const workspaceRows = ids.length
        ? await prisma.workspace.findMany({
            where: {
              groupId: {
                in: ids,
              },
            },

            select: {
              groupId: true,
              groupName: true,
              groupLogo: true,
              customName: true,
            },
          })
        : [];

      const workspaces = workspaceRows.map((workspace) => ({
        groupId: workspace.groupId,
        groupThumbnail: workspace.groupLogo ?? '',
        groupName: workspace.customName ?? workspace.groupName ?? '',
      }));

      const result: Data = {
        success: true,

        user: {
          userId,
          username: roblox.username,
          displayname: roblox.displayname,
          thumbnail: roblox.thumbnail,

          canMakeWorkspace: dbuser?.isOwner ?? false,
          registered: dbuser?.registered ?? false,

          birthdayDay: dbuser?.birthdayDay ?? null,
          birthdayMonth: dbuser?.birthdayMonth ?? null,

          isFirstLogin: dbuser?.isFirstLogin ?? true,
          hasPassword: Boolean(dbuser?.info?.passwordhash),

          discordUser: dbuser?.discordUser
            ? {
                discordUserId: dbuser.discordUser.discordUserId.toString(),
                username: dbuser.discordUser.username,
                avatar: dbuser.discordUser.avatar,
              }
            : null,

          googleUser: dbuser?.googleUser
            ? {
                username: dbuser.googleUser.username,
                avatar: dbuser.googleUser.avatar ?? null,
                email: dbuser.googleUser.email ?? null,
              }
            : null,
        },

        workspaces,
      };

      setImmediate(async () => {
        try {
          await prisma.user.update({
            where: {
              userid: userId,
            },

            data: {
              picture: roblox.thumbnail,
              username: roblox.username,
              registered: true,
            },
          });
        } catch (err) {
          console.error('[User Sync]', err);
        }
      });

      return result;
    },
    {
      freshFor: 30,
      staleFor: 300,
    },
  );

  return res.status(200).json(response);
}
