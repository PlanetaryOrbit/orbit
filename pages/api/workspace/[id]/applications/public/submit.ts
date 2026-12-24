import {
  authenticatePublicApplicationApi,
  computeEligibility,
  parseRobloxUserId,
  rateLimitPublic,
  sanitizeText,
  sendApplicationDiscordWebhook,
  serializeBigInts,
  validateAnswerValue,
} from '@/utils/applications';
import prisma from '@/utils/database';
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  const workspaceGroupId = parseInt(req.query.id as string);
  if (Number.isNaN(workspaceGroupId))
    return res.status(400).json({ success: false, error: 'Invalid workspace' });

  const robloxUserId = parseRobloxUserId(req.body?.robloxUserId);
  if (!robloxUserId)
    return res.status(400).json({ success: false, error: 'robloxUserId is required' });
  if (
    !(await rateLimitPublic(
      req,
      res,
      `public-app-submit:${workspaceGroupId}:${robloxUserId.toString()}`,
      5,
      10 * 60 * 1000,
    ))
  )
    return;

  const auth = await authenticatePublicApplicationApi(req, res, workspaceGroupId);
  if (!auth) return;

  const positionId = sanitizeText(req.body?.positionId, 100);
  if (!positionId) return res.status(400).json({ success: false, error: 'positionId is required' });

  const position = await (prisma as any).applicationPosition.findFirst({
    where: { id: positionId, workspaceGroupId },
    include: { questions: { orderBy: { order: 'asc' } } },
  });
  if (!position) return res.status(404).json({ success: false, error: 'Position not found' });

  const eligibility = await computeEligibility({ workspaceGroupId, position, robloxUserId });
  if (!eligibility.eligible) {
    return res
      .status(400)
      .json({
        success: false,
        error: eligibility.reasons[0] || 'Not eligible',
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
    answerCreates.push({ questionId: q.id, value: validated.value as any });
  }

  const applicantUser = await prisma.user.findUnique({
    where: { userid: robloxUserId },
    select: { userid: true, username: true },
  });

  const app = await (prisma as any).applicationSubmission.create({
    data: {
      workspaceGroupId,
      positionId: position.id,
      applicantUserId: applicantUser?.userid ?? null,
      applicantRobloxId: robloxUserId,
      applicantUsername:
        applicantUser?.username ??
        (typeof req.body?.username === 'string' ? sanitizeText(req.body.username, 50) : null),
      status: 'pending',
      answers: { create: answerCreates },
    },
    include: { position: { select: { title: true } } },
  });

  if (auth.discordWebhookUrl) {
    const base = process.env.PUBLIC_URL || '';
    await sendApplicationDiscordWebhook(auth.discordWebhookUrl, {
      embeds: [
        {
          title: 'New application submitted (API)',
          color: 0x5865f2,
          fields: [
            { name: 'Position', value: position.title || 'Unknown', inline: true },
            {
              name: 'Applicant',
              value: `${app.applicantUsername || 'User'} (${robloxUserId.toString()})`,
              inline: true,
            },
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
}
