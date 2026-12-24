import {
  computeEligibility,
  getOrCreateApplicationSettings,
  rateLimitPublic,
  sanitizeText,
  sendApplicationDiscordWebhook,
  serializeBigInts,
  validateAnswerValue,
} from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  const userId = BigInt((req as any).auth.userId);

  if (
    !(await rateLimitPublic(
      req,
      res,
      `applications-submit:${workspaceGroupId}:${userId.toString()}`,
      5,
      10 * 60 * 1000,
    ))
  )
    return;

  const settings = await getOrCreateApplicationSettings(workspaceGroupId);
  if (!settings.enabled)
    return res.status(403).json({ success: false, error: 'Applications are currently disabled' });

  const positionId = sanitizeText(req.body?.positionId, 100);
  if (!positionId) return res.status(400).json({ success: false, error: 'positionId is required' });

  const position = await (prisma as any).applicationPosition.findFirst({
    where: { id: positionId, workspaceGroupId },
    include: { questions: { orderBy: { order: 'asc' } } },
  });
  if (!position) return res.status(404).json({ success: false, error: 'Position not found' });

  const eligibility = await computeEligibility({
    workspaceGroupId,
    position,
    robloxUserId: userId,
  });
  if (!eligibility.eligible) {
    return res
      .status(400)
      .json({
        success: false,
        error: eligibility.reasons[0] || 'You are not eligible to apply',
        reasons: eligibility.reasons,
        eligibility,
      });
  }

  const answersIn =
    req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  const answerCreates: { questionId: string; value: any }[] = [];
  for (const q of position.questions) {
    const raw = (answersIn as any)[q.id];
    const validated = validateAnswerValue(q, raw);
    if (!validated.ok)
      return res.status(400).json({ success: false, error: validated.error, field: q.id });
    // Skip storing empty optional nulls? store null for consistency
    answerCreates.push({ questionId: q.id, value: validated.value as any });
  }

  const username = (req as any).session?.username || null;
  const app = await (prisma as any).applicationSubmission.create({
    data: {
      workspaceGroupId,
      positionId: position.id,
      applicantUserId: userId,
      applicantRobloxId: userId,
      applicantUsername: typeof username === 'string' ? username : null,
      status: 'pending',
      answers: { create: answerCreates },
    },
    include: { position: { select: { title: true } } },
  });

  try {
    await logAudit(workspaceGroupId, userId, 'applications.submit', `application:${app.id}`, {
      positionId: position.id,
      positionTitle: position.title,
    });
  } catch {}

  // Discord webhook (optional)
  if (settings.discordWebhookUrl) {
    const base = process.env.PUBLIC_URL || '';
    await sendApplicationDiscordWebhook(settings.discordWebhookUrl, {
      embeds: [
        {
          title: 'New application submitted',
          color: 0x5865f2,
          fields: [
            { name: 'Position', value: position.title || 'Unknown', inline: true },
            {
              name: 'Applicant',
              value: `${app.applicantUsername || 'User'} (${userId.toString()})`,
              inline: true,
            },
            { name: 'Workspace', value: String(workspaceGroupId), inline: true },
          ],
          timestamp: new Date().toISOString(),
          url: base
            ? `${base}/workspace/${workspaceGroupId}/applications/manage/${app.id}`
            : undefined,
        },
      ],
    });
  }

  return res.status(200).json({ success: true, application: serializeBigInts(app) });
});
