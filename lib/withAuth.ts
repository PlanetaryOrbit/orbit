import { validateApiKey } from '@/utils/api-auth';
import { clearSessionCookie } from '@/utils/authCookies';
import { getConfig } from '@/utils/configEngine';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { getSessionByToken } from '@/utils/session';
import { isUserBanned } from '@/utils/workspaceBans';
import * as cookie from 'cookie';
import type {
  NextApiHandler,
  NextApiRequest,
  NextApiResponse,
  GetServerSidePropsContext,
  GetServerSidePropsResult,
} from 'next';
import zxcvbn from 'zxcvbn';

import { verifyWorkspace } from './security';

if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error('SESSION_SECRET must be configured in production');
  }

  if (secret === 'supersecretpassword') {
    throw new Error('SESSION_SECRET must be changed from the default secret in production');
  }

  const strength = zxcvbn(secret);

  if (strength.score < 4) {
    throw new Error(
      `SESSION_SECRET is not strong enough. Score: ${strength.score}/4. Please generate a secret using "openssl rand -base64 32".`,
    );
  }
}

export type AuthHandler<T = any> = (
  req: AuthenticatedRequest,
  res: NextApiResponse<T>,
) => unknown | Promise<unknown>;

export interface AuthenticatedRequest extends NextApiRequest {
  auth: {
    userId: bigint;
    token: string;
    session: Awaited<ReturnType<typeof getSessionByToken>>;
  };
  session: {
    userid: bigint;
  };
}

export interface APIRequest extends NextApiRequest {
  workspaceId?: bigint;
  apiKey?: {
    id: string;
    createdById: bigint;
  };
}

// The board key is shipped inside the downloadable planetaryboard.rbxmx model,
// so treat it as public and only accept it on the endpoints that model calls.
const BOARD_KEY_PATH_PATTERNS = [
  /^\/api\/public\/v1\/workspace\/([^/]+)\/info$/,
  /^\/api\/public\/v1\/workspace\/([^/]+)\/sessions\/upcoming$/,
];
const BOARD_KEY_QUERY_PARAMS = new Set(['id', 'category']);

function isBoardKeyRequestAllowed(req: NextApiRequest, workspaceId?: number): boolean {
  if (!workspaceId || req.method !== 'GET' || !req.url) return false;

  if (Object.keys(req.query).some((param) => !BOARD_KEY_QUERY_PARAMS.has(param))) return false;

  try {
    const pathname = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
    const match = BOARD_KEY_PATH_PATTERNS.map((pattern) => pathname.match(pattern)).find(Boolean);
    if (!match) return false;

    return Number(decodeURIComponent(match[1])) === workspaceId;
  } catch {
    return false;
  }
}

export function withAuth(
  handler: (req: AuthenticatedRequest, res: NextApiResponse) => any,
): NextApiHandler {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (!verifyWorkspace(req))
      return res.status(400).send({
        success: false,
        error: 'Not valid workspace',
      });
    try {
      const cookies = cookie.parse(req.headers.cookie || '');

      if (!cookies.session_token) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
      }

      const session = await getSessionByToken(cookies.session_token);

      if (!session) {
        clearSessionCookie(res);

        return res.status(401).json({
          success: false,
          error: 'Invalid or expired session',
        });
      }

      const authReq = req as AuthenticatedRequest;

      authReq.auth = {
        userId: session.userId,
        token: cookies.session_token,
        session,
      };

      authReq.session = {
        userid: BigInt(session.userId),
      } as AuthenticatedRequest['session'];

      const workspaceId =
        typeof req.query.id === 'string' && req.url?.startsWith('/api/workspace/')
          ? Number(req.query.id)
          : NaN;

      if (Number.isFinite(workspaceId) && (await isUserBanned(workspaceId, session.userId))) {
        return res.status(403).json({
          success: false,
          error: 'Banned from this workspace',
        });
      }

      // This is potentionally a problem, we verify CSRF globally but that does cause a lot of unplanned behavior.
      if (!validateCsrf(req, res)) {
        return res.status(403).json({
          success: false,
          error: 'CSRF validation failed. Invalid origin or referer.',
        });
      }

      return handler(authReq, res);
    } catch (error) {
      console.error('Authentication error:', error);

      return res.status(500).json({
        success: false,
        error: 'Authentication failed',
      });
    }
  };
}

export function withKey(
  handler: (req: NextApiRequest, res: NextApiResponse) => any,
): NextApiHandler {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (!verifyWorkspace(req))
      return res.status(400).send({
        success: false,
        error: 'Not valid workspace',
      });
    const { id } = req.query;
    try {
      const auth = req.headers.authorization;

      if (!auth) {
        return res.status(401).json({
          success: false,
          error: 'Missing or invalid Authorization header',
        });
      }

      const workspaceId = Array.isArray(id) ? parseInt(id[0]) : id ? parseInt(id) : undefined;

      let authenticated = false;

      if (auth.startsWith('Bearer ')) {
        const apiKey = auth.replace('Bearer ', '');

        const key = await validateApiKey(apiKey, workspaceId ?? 0);

        if (key) {
          if (id && key.workspaceGroupId !== workspaceId) {
            return res.status(403).json({
              success: false,
              error: 'Access denied',
            });
          }

          (req as APIRequest).apiKey = {
            id: key.id,
            createdById: BigInt(key.createdById),
          };
          authenticated = true;
        }
      }

      if (!authenticated && isBoardKeyRequestAllowed(req, workspaceId)) {
        const secretKey = await getConfig('board_key', workspaceId as number);
        if (secretKey?.key && secretKey.key === auth) {
          authenticated = true;
        }
      }

      if (!authenticated) {
        return res.status(401).json({ success: false, error: 'Invalid API key' });
      }

      return handler(req, res);
    } catch (error) {
      console.error('Authentication error:', error);
      return res.status(500).json({ success: false, error: 'Authentication failed' });
    }
  };
}

export function withAuthSsr<
  P extends {
    [key: string]: unknown;
  } = {
    [key: string]: unknown;
  },
>(
  handler: (
    context: GetServerSidePropsContext & {
      req: GetServerSidePropsContext['req'] & {
        auth: {
          userId: bigint;

          token: string;

          session: Awaited<ReturnType<typeof getSessionByToken>>;
        };
      };
    },
  ) => GetServerSidePropsResult<P> | Promise<GetServerSidePropsResult<P>>,
) {
  return async (context: GetServerSidePropsContext) => {
    try {
      const cookies = cookie.parse(context.req.headers.cookie || '');

      const token = cookies.session_token;

      if (!token) {
        return {
          redirect: {
            destination: '/login',
            permanent: false,
          },
        };
      }

      const session = await getSessionByToken(token);

      if (!session) {
        clearSessionCookie(context.res as NextApiResponse);

        return {
          redirect: {
            destination: '/login',
            permanent: false,
          },
        };
      }

      (context.req as any).auth = {
        userId: session.userId,
        token,
        session,
      };

      const workspaceId = Number(context.query.id);

      if (Number.isFinite(workspaceId) && (await isUserBanned(workspaceId, session.userId))) {
        return {
          redirect: {
            destination: '/',
            permanent: false,
          },
        };
      }

      return handler(context as any);
    } catch (error) {
      console.error('SSR Authentication error:', error);

      return {
        redirect: {
          destination: '/login',
          permanent: false,
        },
      };
    }
  };
}

export function withInstanceAuth(handler: AuthHandler): NextApiHandler {
  return async (req, res) => {
    try {
      const cookies = cookie.parse(req.headers.cookie || '');

      if (!cookies.session_token) {
        return res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
      }

      const session = await getSessionByToken(cookies.session_token);

      if (!session) {
        return res.status(401).json({
          success: false,
          error: 'Invalid session',
        });
      }

      const authReq = req as AuthenticatedRequest;

      authReq.auth = {
        userId: session.userId,
        token: cookies.session_token,
        session,
      };

      authReq.session = {
        userid: BigInt(session.userId),
      };

      return handler(authReq, res);
    } catch {
      return res.status(500).json({
        success: false,
        error: 'Authentication failed',
      });
    }
  };
}
