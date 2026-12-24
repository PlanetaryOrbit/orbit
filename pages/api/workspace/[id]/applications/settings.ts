import {
  generatePublicApiKey,
  getOrCreateApplicationSettings,
  sanitizeOptionalText,
  shapeApplicationSettings,
} from '@/utils/applications';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiRequest, NextApiResponse } from 'next';

export default withPermissionCheck(
  async (req: NextApiRequest, res: NextApiResponse) => {
    const workspaceGroupId = parseInt(req.query.id as string);

    if (req.method === 'GET') {
      const settings = await getOrCreateApplicationSettings(workspaceGroupId);
      return res.status(200).json({ success: true, settings: shapeApplicationSettings(settings) });
    }

    if (req.method === 'POST') {
      // generate/rotate public API key
      if (req.body?.action === 'rotate_api_key') {
        const before = await getOrCreateApplicationSettings(workspaceGroupId);
        const key = generatePublicApiKey();
        const updated = await (prisma as any).applicationSettings.update({
          where: { workspaceGroupId },
          data: {
            publicApiKeyHash: key.hash,
            publicApiKeyPrefix: key.prefix,
            publicApiKeyCreatedAt: new Date(),
          },
        });
        try {
          await logAudit(
            workspaceGroupId,
            (req as any).auth?.userId || null,
            'applications.settings.rotate_api_key',
            'application_settings',
            {
              before: { publicApiKeyPrefix: before.publicApiKeyPrefix },
              after: { publicApiKeyPrefix: updated.publicApiKeyPrefix },
            },
          );
        } catch {}
        return res
          .status(200)
          .json({ success: true, key: key.raw, settings: shapeApplicationSettings(updated) });
      }

      if (req.body?.action === 'revoke_api_key') {
        const before = await getOrCreateApplicationSettings(workspaceGroupId);
        const updated = await (prisma as any).applicationSettings.update({
          where: { workspaceGroupId },
          data: {
            publicApiKeyHash: null,
            publicApiKeyPrefix: null,
            publicApiKeyCreatedAt: null,
            publicApiKeyLastUsedAt: null,
          },
        });
        try {
          await logAudit(
            workspaceGroupId,
            (req as any).auth?.userId || null,
            'applications.settings.revoke_api_key',
            'application_settings',
            {
              before: { publicApiKeyPrefix: before.publicApiKeyPrefix },
              after: { publicApiKeyPrefix: null },
            },
          );
        } catch {}
        return res.status(200).json({ success: true, settings: shapeApplicationSettings(updated) });
      }

      return res.status(400).json({ success: false, error: 'Unknown action' });
    }

    if (req.method === 'PATCH') {
      const before = await getOrCreateApplicationSettings(workspaceGroupId);
      const discordWebhookUrl =
        req.body?.discordWebhookUrl !== undefined
          ? sanitizeOptionalText(req.body.discordWebhookUrl, 500)
          : before.discordWebhookUrl;
      if (
        discordWebhookUrl &&
        !/^https:\/\/(discord(app)?\.com)\/api\/webhooks\//.test(discordWebhookUrl)
      ) {
        return res
          .status(400)
          .json({
            success: false,
            error: 'Discord webhook URL must be a valid Discord webhook URL',
          });
      }
      const defaultCooldownDays =
        req.body?.defaultCooldownDays !== undefined
          ? Math.max(0, Math.min(365, Math.floor(Number(req.body.defaultCooldownDays) || 0)))
          : before.defaultCooldownDays;

      const updated = await (prisma as any).applicationSettings.upsert({
        where: { workspaceGroupId },
        create: {
          workspaceGroupId,
          enabled: req.body?.enabled !== undefined ? !!req.body.enabled : false,
          discordWebhookUrl,
          autoRankOnAccept:
            req.body?.autoRankOnAccept !== undefined ? !!req.body.autoRankOnAccept : false,
          defaultCooldownDays,
        },
        update: {
          enabled: req.body?.enabled !== undefined ? !!req.body.enabled : before.enabled,
          discordWebhookUrl,
          autoRankOnAccept:
            req.body?.autoRankOnAccept !== undefined
              ? !!req.body.autoRankOnAccept
              : before.autoRankOnAccept,
          defaultCooldownDays,
        },
      });

      try {
        await logAudit(
          workspaceGroupId,
          (req as any).auth?.userId || null,
          'applications.settings.update',
          'application_settings',
          {
            before: shapeApplicationSettings(before),
            after: shapeApplicationSettings(updated),
          },
        );
      } catch {}

      return res.status(200).json({ success: true, settings: shapeApplicationSettings(updated) });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  },
  ['applications.manage'],
);
