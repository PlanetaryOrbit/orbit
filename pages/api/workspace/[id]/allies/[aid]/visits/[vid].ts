import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import prisma from '@/utils/database';
// Next.js API route support: https://nextjs.org/docs/api-routes/introduction
import type { NextApiResponse } from 'next';
type Data = {
  success: boolean;
  error?: string;
  ally?: any;
};

const withAllyPermissionCheck = (handler: any) => {
  return withAuth(async (req: AuthenticatedRequest, res: NextApiResponse) => {
    const uid = req.auth.userId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
    if (!req.query.id)
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    if (!req.query.aid) return res.status(400).json({ success: false, error: 'Missing ally ID' });

    const workspaceId = parseInt(req.query.id as string);
    const allyId = req.query.aid as string;

    const user = await prisma.user.findFirst({
      where: {
        userid: BigInt(uid),
      },
      include: {
        roles: {
          where: {
            workspaceGroupId: workspaceId,
          },
        },
        workspaceMemberships: {
          where: {
            workspaceGroupId: workspaceId,
          },
        },
      },
    });

    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const membership = user.workspaceMemberships[0];
    const isAdmin = membership?.isAdmin || false;
    const userrole = user.roles[0];
    if (!userrole) return res.status(401).json({ success: false, error: 'Unauthorized' });

    // Check if user has management permissions
    if (isAdmin) return handler(req, res);
    if (req.method === 'DELETE' && userrole.permissions?.includes('delete_alliance_visits'))
      return handler(req, res);
    if (req.method === 'PATCH' && userrole.permissions?.includes('edit_alliance_visits'))
      return handler(req, res);

    // Check if user is a representative of this specific ally
    const ally = await prisma.ally.findFirst({
      where: {
        id: allyId,
        workspaceGroupId: workspaceId,
        reps: {
          some: {
            userid: BigInt(uid),
          },
        },
      },
    });

    if (ally) return handler(req, res);

    return res.status(401).json({ success: false, error: 'Unauthorized' });
  });
};

export default withAllyPermissionCheck(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse<Data>) {
  if (!req.auth.userId) return res.status(401).json({ success: false, error: 'Not logged in' });
  if (!req.query.vid) return res.status(400).json({ success: false, error: 'Missing ally id' });
  if (typeof req.query.aid !== 'string')
    return res.status(400).json({ success: false, error: 'Invalid ally id' });
  const visitExists = await prisma.allyVisit.findFirst({
    where: {
      id: req.query.vid as string,
      allyId: req.query.aid as string,
      ally: {
        workspaceGroupId: Number(req.query.id),
      },
    },
  });
  if (!visitExists) {
    return res.status(404).json({
      success: false,
      error: 'Visit not found',
    });
  }
  if (req.method == 'DELETE') {
    try {
      // @ts-ignore
      const visit = await prisma.allyVisit.delete({
        where: {
          // @ts-ignore
          id: req.query.vid,
        },
      });

      return res.status(200).json({ success: true });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ success: false, error: 'Something went wrong' });
    }
  } else if (req.method == 'PATCH') {
    try {
      if (!req.body.name || !req.body.time)
        return res.status(400).json({ success: false, error: 'Missing data' });

      const updateData: any = {
        name: req.body.name,
        time: new Date(req.body.time),
      };

      if (req.body.participants !== undefined) {
        updateData.participants = req.body.participants.map((p: number) => BigInt(p));
      }

      const visit = await prisma.allyVisit.update({
        where: {
          id: req.query.vid as string,
        },
        data: updateData,
      });

      return res.status(200).json({ success: true });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ success: false, error: 'Something went wrong' });
    }
  } else {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
}
