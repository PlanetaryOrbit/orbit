import { withAuth, AuthenticatedRequest } from '@/lib/withAuth';
import cache from '@/utils/cache';
import { deleteSession } from '@/utils/session';
import { NextApiResponse } from 'next';

export default withAuth(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  try {
    await deleteSession(req.auth.token);

    // Clear cached session data if present
    await cache.del(`session:${req.auth.token}`);

    const secure = process.env.NODE_ENV === 'production' ? 'Secure;' : '';
    res.setHeader('Set-Cookie', [
      ['session_token=;', 'Path=/;', 'HttpOnly;', 'SameSite=lax;', 'Max-Age=0;', secure].join(' '),
      ['orbit_session_ok=;', 'Path=/;', 'HttpOnly;', 'SameSite=lax;', 'Max-Age=0;', secure].join(
        ' ',
      ),
    ]);

    return res.status(200).json({
      success: true,
    });
  } catch (error) {
    console.error('Logout error:', error);

    return res.status(500).json({
      success: false,
      error: 'Failed to logout',
    });
  }
}
