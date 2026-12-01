import { setSessionCookie } from '@/utils/authCookies';
import cache from '@/utils/cache';
import prisma from '@/utils/database';
import { sendLoginAlertEmail } from '@/utils/emailEvents';
import { checkRateLimit, getClientIp, sendRateLimitExceeded } from '@/utils/rateLimit';
import { createSession } from '@/utils/session';
import { getUsername, getThumbnail, getDisplayName } from '@/utils/userinfoEngine';
import bcryptjs from 'bcryptjs';
import type { NextApiRequest, NextApiResponse } from 'next';
import * as noblox from 'noblox.js';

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

async function getCachedGroupInfo(groupId: number) {
  const cacheKey = `roblox:group:${groupId}`;

  let cached = await cache.get<{
    logo: string;
    group: {
      name: string;
    };
  }>(cacheKey);

  if (cached) {
    return cached;
  }

  try {
    await new Promise((resolve) => setTimeout(resolve, 200));

    const [logo, group] = await Promise.all([
      noblox.getLogo(groupId, '420x420').catch(() => '/default-group-logo.svg'),

      noblox.getGroup(groupId).catch(() => ({
        name: `Group ${groupId}`,
      })),
    ]);

    cached = {
      logo,
      group: {
        name: group.name,
      },
    };

    await cache.set(cacheKey, cached, 900);

    return cached;
  } catch (error) {
    console.warn(`Failed to fetch group ${groupId}:`, error);

    return {
      logo: '/default-group-logo.svg',
      group: {
        name: `Group ${groupId}`,
      },
    };
  }
}

type User = {
  userId: number;
  username: string;
  displayname: string;
  thumbnail: string;
  isOwner: boolean;
};

type DatabaseUser = {
  info: { passwordhash: string } | null;
  roles: { workspaceGroupId: number }[];
  isOwner: boolean;
};

type DatabaseResponse = DatabaseUser | { error: string };

type Response = {
  success: boolean;
  error?: string;
  user?: User;
  workspaces?: {
    groupId: number;
    groupthumbnail: string;
    groupname: string;
  }[];
};

async function safeBcryptCompare(password: string, hash: string): Promise<boolean> {
  try {
    return await bcryptjs.compare(password, hash);
  } catch (error) {
    console.error('Error comparing passwords:', error);
    return false;
  }
}

async function handler(req: NextApiRequest, res: NextApiResponse<Response>) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({
        success: false,
        error: 'Method not allowed',
      });
    }

    if (!(await checkRateLimit(req, 'login', 30, 15 * 60_000))) {
      return sendRateLimitExceeded(res);
    }

    if (!req.body.username || !req.body.password) {
      return res.status(400).json({
        success: false,
        error: 'Username and password are required',
      });
    }

    const usernameKey = req.body.username.toLowerCase();

    let id = await cache.get<number>(`roblox:id:${usernameKey}`);

    if (!id) {
      try {
        id = await lookupRobloxUserId(req.body.username);

        if (id) {
          await cache.set(`roblox:id:${usernameKey}`, id, 3600);
        }
      } catch (error) {
        console.error('[Roblox] Login username lookup failed:', {
          username: req.body.username,
          error,
        });

        if (error instanceof Error && error.message.includes('429')) {
          return res.status(503).json({
            success: false,
            error: 'Roblox is temporarily limiting requests. Please wait a moment and try again.',
          });
        }

        return res.status(502).json({
          success: false,
          error:
            "We couldn't contact Roblox to verify your username. Please try again in a moment.",
        });
      }
    }

    if (!id) {
      return res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
    }

    let user = await cache.get<DatabaseUser>(`login:user:${id}`);

    if (!user) {
      user = (await prisma.user
        .findUnique({
          where: {
            userid: id,
          },
          select: {
            info: true,
            roles: true,
            isOwner: true,
          },
        })
        .catch((error) => {
          console.error('Database error:', error);

          if (error.name === 'PrismaClientInitializationError') {
            return {
              error: 'Database connection error',
            } as DatabaseResponse;
          }

          return null;
        })) as DatabaseUser | null;

      if (user && !('error' in user)) {
        await cache.set(`login:user:${id}`, user, 300);
      }
    }

    if (user && 'error' in user) {
      return res.status(503).json({
        success: false,
        error: 'Database service is temporarily unavailable. Please try again later.',
      });
    }

    if (!user || !user.info?.passwordhash) {
      return res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
    }

    const valid = await safeBcryptCompare(req.body.password, user.info.passwordhash);

    if (!valid) {
      return res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
    }

    const session = await createSession(BigInt(id), getClientIp(req), req.headers['user-agent']);

    setSessionCookie(res, session.token);

    const ip = getClientIp(req);
    const knownAddress = await prisma.authSession
      .findFirst({
        where: { userId: BigInt(id), ipAddress: ip, NOT: { id: session.id } },
        select: { id: true },
      })
      .catch(() => ({ id: 'unknown' }));

    if (!knownAddress) {
      await sendLoginAlertEmail(BigInt(id), {
        ip,
        userAgent: req.headers['user-agent'] ?? null,
      });
    }

    let username = await cache.get<string>(`roblox:username:${id}`);

    if (!username) {
      username = await getUsername(id);
      await cache.set(`roblox:username:${id}`, username, 3600);
    }

    let displayname = await cache.get<string>(`roblox:displayname:${id}`);

    if (!displayname) {
      displayname = await getDisplayName(id);
      await cache.set(`roblox:displayname:${id}`, displayname, 3600);
    }

    let thumbnail = await cache.get<string>(`roblox:thumbnail:${id}`);

    if (!thumbnail) {
      thumbnail = getThumbnail(id);
      await cache.set(`roblox:thumbnail:${id}`, thumbnail, 3600);
    }

    const tovyuser: User = {
      userId: id,
      username,
      displayname,
      thumbnail,
      isOwner: user.isOwner || false,
    };

    let roles: any[] = [];

    if (user.roles.length) {
      try {
        roles = await Promise.all(
          user.roles.map(async (role) => {
            const { logo, group } = await getCachedGroupInfo(role.workspaceGroupId);

            return {
              groupId: role.workspaceGroupId,
              groupThumbnail: logo,
              groupName: group.name,
            };
          }),
        );
      } catch (error) {
        console.error('Error fetching group information:', error);

        roles = user.roles.map((role) => ({
          groupId: role.workspaceGroupId,
          groupThumbnail: '/default-group-logo.svg',
          groupName: `Group ${role.workspaceGroupId}`,
        }));
      }
    }

    return res.status(200).json({
      success: true,
      user: tovyuser,
      workspaces: roles,
    });
  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      error: 'An unexpected error occurred during login',
    });
  }
}

export default handler;
