import {
  getOrCreateApplicationSettings,
  getRobloxUserCreatedSafe,
  getRobloxUsernameSafe,
  getWorkspaceMemberRank,
  sendApplicationDiscordWebhook,
  serializeBigInts,
} from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import { RankGunAPI, getRankGun } from '@/utils/rankgun';
import * as rbx from '@/utils/roblox';
import type { NextApiRequest, NextApiResponse } from 'next';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const workspaceGroupId = parseInt(req.query.id as string);
  const applicationId = String(req.query.applicationId || '');

  const app = await (prisma as any).applicationSubmission.findFirst({
    where: { id: applicationId, workspaceGroupId },
    include: {
      position: { include: { questions: { orderBy: { order: 'asc' } } } },
      answers: { include: { question: true } },
      comments: {
        include: { author: { select: { userid: true, username: true, picture: true } } },
        orderBy: { createdAt: 'desc' },
      },
      reviewer: { select: { userid: true, username: true, picture: true } },
      applicant: { select: { userid: true, username: true, picture: true } },
    },
  });
  if (!app) return res.status(404).json({ success: false, error: 'Application not found' });

  if (req.method === 'GET') {
    const [rank, createdAt, username, history] = await Promise.all([
      getWorkspaceMemberRank(workspaceGroupId, app.applicantRobloxId),
      getRobloxUserCreatedSafe(app.applicantRobloxId),
      app.applicantUsername
        ? Promise.resolve(app.applicantUsername)
        : getRobloxUsernameSafe(app.applicantRobloxId),
      (prisma as any).applicationSubmission.findMany({
        where: { workspaceGroupId, applicantRobloxId: app.applicantRobloxId, NOT: { id: app.id } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          status: true,
          createdAt: true,
          reviewedAt: true,
          decisionReason: true,
          position: { select: { id: true, title: true } },
        },
      }),
    ]);

    return res.status(200).json({
      success: true,
      application: serializeBigInts({
        ...app,
        applicantProfile: {
          robloxId: app.applicantRobloxId.toString(),
          username: username || app.applicantUsername || app.applicantRobloxId.toString(),
          avatarUrl: `/api/workspace/${workspaceGroupId}/avatar/${app.applicantRobloxId.toString()}`,
          rank,
          accountCreatedAt: createdAt ? createdAt.toISOString() : null,
          accountAgeDays: createdAt
            ? Math.floor((Date.now() - createdAt.getTime()) / 86400000)
            : null,
        },
        history: history.map((h: any) => ({ ...h, position: h.position })),
      }),
    });
  }

  if (req.method === 'PATCH') {
    // reviewers/managers only
    const user = await prisma.user.findFirst({
      where: { userid: BigInt((req as any).auth.userId) },
      include: {
        roles: { where: { workspaceGroupId } },
        workspaceMemberships: { where: { workspaceGroupId } },
      },
    });
    const isAdmin = !!user?.workspaceMemberships?.[0]?.isAdmin;
    const canReview =
      isAdmin ||
      !!user?.roles?.some(
        (r: any) =>
          r.permissions.includes('applications.review') ||
          r.permissions.includes('applications.manage') ||
          r.permissions.includes('admin'),
      );
    if (!canReview)
      return res
        .status(403)
        .json({ success: false, error: 'You do not have permission to review applications' });
    // review action
    const action = String(req.body?.action || '');
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 2000) : '';
    if (!['accept', 'deny'].includes(action))
      return res.status(400).json({ success: false, error: 'Invalid action' });
    if (!reason)
      return res.status(400).json({ success: false, error: 'A decision reason is required' });
    if (app.status !== 'pending')
      return res
        .status(400)
        .json({ success: false, error: 'Only pending applications can be reviewed' });

    const reviewerId = BigInt((req as any).auth.userId);
    const newStatus = action === 'accept' ? 'accepted' : 'denied';
    let rankApplied = false;
    let rankError: string | null = null;

    if (action === 'accept') {
      const settings = await getOrCreateApplicationSettings(workspaceGroupId);
      if (settings.autoRankOnAccept && app.position.autoRankTargetRoleId != null) {
        try {
          const rankGun = await getRankGun(workspaceGroupId);
          if (rankGun) {
            const api = new RankGunAPI(rankGun);
            const result = await api.setUserRank(
              Number(app.applicantRobloxId),
              String(workspaceGroupId),
              Number(app.position.autoRankTargetRoleId),
            );
            if (!result.success) {
              rankError = result.error || result.message || 'Failed to apply rank via RankGun';
            } else {
              rankApplied = true;
            }
          } else {
            // fallback to Roblox Open Cloud using stored roblox_opencloud config
            // get Roblox OC api key from config table
            const oc = await prisma.config.findFirst({
              where: { workspaceGroupId, key: 'roblox_opencloud' },
            });
            const ocKey = (oc?.value as any)?.key as string | undefined;
            if (!ocKey) {
              rankError = 'No ranking integration configured (RankGun or Roblox Open Cloud).';
            } else {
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
      }
    }

    const updated = await (prisma as any).applicationSubmission.update({
      where: { id: app.id },
      data: {
        status: newStatus,
        reviewerId,
        decisionReason: reason,
        reviewedAt: new Date(),
        rankApplied,
        rankError,
      },
      include: { position: { select: { title: true } } },
    });

    try {
      await logAudit(
        workspaceGroupId,
        reviewerId,
        action === 'accept' ? 'applications.accept' : 'applications.deny',
        `application:${app.id}`,
        {
          before: { status: app.status },
          after: { status: updated.status, rankApplied, rankError },
          reason,
        },
      );
    } catch {}

    // Discord webhook (optional)
    const settings = await getOrCreateApplicationSettings(workspaceGroupId);
    if (settings.discordWebhookUrl) {
      await sendApplicationDiscordWebhook(settings.discordWebhookUrl, {
        embeds: [
          {
            title: action === 'accept' ? 'Application accepted' : 'Application denied',
            color: action === 'accept' ? 0x22c55e : 0xef4444,
            fields: [
              { name: 'Position', value: app.position.title, inline: true },
              {
                name: 'Applicant',
                value: `${app.applicantUsername || app.applicantRobloxId.toString()} (${app.applicantRobloxId.toString()})`,
                inline: true,
              },
              { name: 'Reason', value: reason.slice(0, 1000) },
              ...(rankError ? [{ name: 'Rank issue', value: rankError.slice(0, 1000) }] : []),
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      });
    }

    return res
      .status(200)
      .json({ success: true, application: serializeBigInts(updated), rankApplied, rankError });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

export default withPermissionCheck(handler, [
  'applications.view',
  'applications.review',
  'applications.manage',
]);
