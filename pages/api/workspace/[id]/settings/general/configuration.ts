import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { getConfig } from '@/utils/configEngine';
import prisma from '@/utils/database';
import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  value?: any;
};

/* provide configuration for sidebar:
	- guides
	- ally
	- sessions
	- notices
	- leaderboard
	- policies
*/

async function handler(req: AuthenticatedRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'GET')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  if (!req.auth.userId) return res.status(401).json({ success: false, error: 'Not logged in' });
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceGroupId_userId: {
        workspaceGroupId: parseInt(req.query.id as string),
        userId: req.auth.userId,
      },
    },
  });

  if (!membership) {
    return res.status(403).json({
      success: false,
      error: 'Not a member of this workspace',
    });
  }

  const configuration = await Promise.all([
    getConfig('guides', parseInt(req.query.id as string)),
    getConfig('allies', parseInt(req.query.id as string)),
    getConfig('sessions', parseInt(req.query.id as string)),
    getConfig('notices', parseInt(req.query.id as string)),
    getConfig('resignations', parseInt(req.query.id as string)),
    getConfig('leaderboard', parseInt(req.query.id as string)),
    getConfig('policies', parseInt(req.query.id as string)),
    getConfig('recommendations', parseInt(req.query.id as string)),
    getConfig('applications', parseInt(req.query.id as string)),
  ]);

  const keys = [
    'guides',
    'allies',
    'sessions',
    'notices',
    'resignations',
    'leaderboard',
    'policies',
    'recommendations',
    'applications',
  ];
  return res.status(200).json({
    success: true,
    value: configuration.reduce(
      (acc, curr, index) => {
        acc[keys[index]] = curr;
        return acc;
      },
      {} as Record<string, any>,
    ),
  });
}

export default withAuth(handler);
