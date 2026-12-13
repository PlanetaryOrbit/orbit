import { withKey } from '@/lib/withAuth';
import prisma from '@/utils/database';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withKey(handler);

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const workspaceId = Number.parseInt(req.query.id as string);
  if (!workspaceId) return res.status(400).json({ success: false, error: 'Missing workspace ID' });

  // list or lookup if userid param query is defined
  if (req.method == 'GET') {
    const userIdParam = req.query['userid'] as string;
    if (!userIdParam) {
      const bans = await prisma.workspaceBan.findMany({ where: { workspaceGroupId: workspaceId } });
      return res.status(200).json({ success: true, data: bans });
    } else {
      const Validation = Number.parseInt(userIdParam);
      if (!Validation)
        return res
          .status(400)
          .json({ success: false, error: 'Validation for parameter userid failed' });
      const ban = await prisma.workspaceBan.findFirst({
        where: { workspaceGroupId: workspaceId, userId: Validation },
      });
      if (ban) {
        return res.status(200).json({ success: true, data: ban });
      } else {
        return res
          .status(404)
          .json({ success: false, error: `No ban records for ${Validation} found.` });
      }
    }
  }

  // create ban
  if (req.method == 'POST') {
    const userIdHeader = req.headers['userid'] as string;
    const modIdHeader = req.headers['moderatorid'] as string;
    if (!userIdHeader || !modIdHeader)
      return res.status(400).json({
        success: false,
        error: 'Missing required header(s) (either userid or moderatorid)',
      });

    const Val1 = Number.parseInt(userIdHeader);
    const Val2 = Number.parseInt(modIdHeader);
    if (!Val1)
      return res.status(400).json({ success: false, error: 'Validation for header userid failed' });
    if (!Val2)
      return res
        .status(400)
        .json({ success: false, error: 'Validation for header moderatorid failed' });

    const findResult = await prisma.workspaceBan.findFirst({
      where: { workspaceGroupId: workspaceId, userId: Val1 },
    });
    if (findResult)
      return res
        .status(409)
        .json({ success: false, error: `${Val1} is already banned from the workspace` });

    const IssueBan = await prisma.workspaceBan.create({
      data: {
        userId: Val1,
        bannedById: Val2,
        workspaceGroupId: workspaceId,
        reason: req.headers['reason'] as string,
      },
    });
    return res.status(200).json({ success: true, data: IssueBan });
  }

  // remove ban
  if (req.method == 'DELETE') {
    const userIdHeader = req.headers['userid'] as string;
    const modIdHeader = req.headers['moderatorid'] as string;
    if (!userIdHeader || !modIdHeader)
      return res.status(400).json({ success: false, error: 'Missing required header userid' });

    const Val1 = Number.parseInt(userIdHeader);
    if (!Val1)
      return res.status(400).json({ success: false, error: 'Validation for header userid failed' });

    const findResult = await prisma.workspaceBan.findFirst({
      where: { workspaceGroupId: workspaceId, userId: Val1 },
    });
    if (!findResult)
      return res
        .status(404)
        .json({ success: false, error: `${Val1} isn't banned from the workspace` });

    await prisma.workspaceBan.delete({
      where: { workspaceGroupId_userId: { workspaceGroupId: workspaceId, userId: BigInt(Val1) } },
    });
    return res
      .status(200)
      .json({ success: true, data: 'Revoked the workspace ban from user ' + Val1 });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
