import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { listActiveSessions, deleteAllUserSessions, deleteOtherSessions } from '@/utils/session';
import { NextApiResponse } from 'next';

export async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  try {
    if (req.method === 'GET') {
      const sessions = await listActiveSessions(req.auth.userId);
      return res.status(200).json({
        sessions: sessions.map((s) => ({
          id: s.id,
          browser: s.browser,
          os: s.os,
          device: s.device,
          ipAddress: s.ipAddress,
          createdAt: s.createdAt,
          expiresAt: s.expiresAt,
          isCurrent: s.id === req.auth.session?.id,
          country: s.country,
          region: s.region,
        })),
      });
    }

    if (req.method === 'DELETE') {
      if (req.auth.session?.id) {
        await deleteOtherSessions(req.auth.userId, req.auth.session.id);
      } else {
        await deleteAllUserSessions(req.auth.userId);
        const secure = process.env.NODE_ENV === 'production' ? 'Secure' : '';
        res.setHeader('Set-Cookie', [
          ['session_token=', 'Path=/', 'HttpOnly', 'SameSite=lax', 'Max-Age=0', secure]
            .filter(Boolean)
            .join('; '),
          ['orbit_session_ok=', 'Path=/', 'HttpOnly', 'SameSite=lax', 'Max-Age=0', secure]
            .filter(Boolean)
            .join('; '),
        ]);
      }
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}

export default withAuth(handler);
