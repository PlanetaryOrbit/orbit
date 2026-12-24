import { getOrCreateApplicationSettings, serializeBigInts } from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import { RankGunAPI, getRankGun } from '@/utils/rankgun';
import * as rbx from '@/utils/roblox';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'POST')
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    const workspaceGroupId = parseInt(req.query.id as string);
    const applicationId = String(req.query.applicationId || '');

    const app = await (prisma as any).applicationSubmission.findFirst({
      where: { id: applicationId, workspaceGroupId },
      include: { position: true },
    });
    if (!app) return res.status(404).json({ success: false, error: 'Application not found' });
    if (app.status !== 'accepted')
      return res
        .status(400)
        .json({ success: false, error: 'Only accepted applications can be ranked' });
    if (app.position.autoRankTargetRoleId == null)
      return res
        .status(400)
        .json({ success: false, error: 'This position has no target rank configured' });

    const settings = await getOrCreateApplicationSettings(workspaceGroupId);
    if (!settings.autoRankOnAccept)
      return res.status(400).json({ success: false, error: 'Auto-rank is disabled in settings' });

    let rankApplied = false;
    let rankError: string | null = null;
    try {
      const rankGun = await getRankGun(workspaceGroupId);
      if (rankGun) {
        const api = new RankGunAPI(rankGun);
        const result = await api.setUserRank(
          Number(app.applicantRobloxId),
          String(workspaceGroupId),
          Number(app.position.autoRankTargetRoleId),
        );
        if (!result.success)
          rankError = result.error || result.message || 'Failed to apply rank via RankGun';
        else rankApplied = true;
      } else {
        const oc = await prisma.config.findFirst({
          where: { workspaceGroupId, key: 'roblox_opencloud' },
        });
        const ocKey = (oc?.value as any)?.key as string | undefined;
        if (!ocKey) rankError = 'No ranking integration configured (RankGun or Roblox Open Cloud).';
        else {
          const result = await rbx.rankChange(
            Number(app.applicantRobloxId),
            workspaceGroupId,
            Number(app.position.autoRankTargetRoleId),
            ocKey,
          );
          if (!result.success)
            rankError = (result as any).error || 'Failed to apply rank via Roblox Open Cloud';
          else rankApplied = true;
        }
      }
    } catch (e: any) {
      rankError = e?.message || 'Ranking failed unexpectedly';
    }

    const updated = await (prisma as any).applicationSubmission.update({
      where: { id: app.id },
      data: { rankApplied, rankError },
    });

    try {
      await logAudit(
        workspaceGroupId,
        (req as any).auth?.userId || null,
        'applications.rank_retry',
        `application:${app.id}`,
        { rankApplied, rankError },
      );
    } catch {}
    return res
      .status(200)
      .json({
        success: rankApplied,
        application: serializeBigInts(updated),
        rankApplied,
        rankError,
      });
  },
  ['applications.review', 'applications.manage'],
);
