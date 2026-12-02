import { AuthenticatedRequest, withAuth } from '@/lib/withAuth';
import { validateCsrf } from '@/utils/csrf';
import prisma from '@/utils/database';
import { EMAIL_CONFIG_KEYS, getEmailConfig, invalidateEmailConfigCache } from '@/utils/email';
import { normalizeDomain } from '@/utils/mailbox/address';
import { invalidateMailboxConfigCache } from '@/utils/mailbox/config';
import type { Prisma } from '@prisma/client';
import type { NextApiResponse } from 'next';

const REDACTED_SECRET = '••••••••';

const EMAIL_KEYS = new Set<string>(EMAIL_CONFIG_KEYS);

/** Accepts either `user@example.com` or `Display Name <user@example.com>`. */
function isValidSender(value: string): boolean {
  const bracketed = value.match(/<([^>]+)>/);
  const address = (bracketed ? bracketed[1] : value).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
}

function envManaged(): boolean {
  return Boolean(
    process.env.EMAIL_PROVIDER ||
    process.env.PB_API_KEY ||
    process.env.PB_FROM ||
    process.env.SMTP_HOST ||
    process.env.SMTP_PORT ||
    process.env.SMTP_SECURE ||
    process.env.SMTP_USER ||
    process.env.SMTP_PASS ||
    process.env.SMTP_FROM ||
    process.env.USER_EMAIL_DOMAIN ||
    process.env.PB_WEBHOOK_SECRET,
  );
}

function envMailboxDomain(): boolean {
  return Boolean(process.env.USER_EMAIL_DOMAIN);
}

function envMailboxWebhookSecret(): boolean {
  return Boolean(process.env.PB_WEBHOOK_SECRET);
}

async function saveConfigRows(updates: { key: string; value: Prisma.InputJsonValue }[]) {
  await Promise.all(
    updates
      .filter(({ value }) => typeof value !== 'string' || value.trim() !== REDACTED_SECRET)
      .map(({ key, value }) =>
        prisma.instanceConfig.upsert({
          where: { key },
          update: { value, updatedAt: new Date() },
          create: { key, value, updatedAt: new Date() },
        }),
      ),
  );

  invalidateEmailConfigCache();
  invalidateMailboxConfigCache();
}

function parseMailboxDomain(userDomain: unknown): string | null {
  const hasDomain = typeof userDomain === 'string' && userDomain.trim() !== '';
  if (!hasDomain) return '';
  return normalizeDomain(userDomain);
}

function envPayload() {
  const pbKey = process.env.PB_API_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const forced = process.env.EMAIL_PROVIDER;

  return {
    provider:
      forced === 'postbound' || forced === 'smtp'
        ? forced
        : pbKey
          ? 'postbound'
          : smtpHost
            ? 'smtp'
            : '',
    from: process.env.PB_FROM || process.env.SMTP_FROM || '',
    postboundKey: pbKey ? REDACTED_SECRET : '',
    smtpHost: smtpHost || '',
    smtpPort: process.env.SMTP_PORT || '',
    smtpSecure: process.env.SMTP_SECURE === 'true',
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS ? REDACTED_SECRET : '',
    userDomain: process.env.USER_EMAIL_DOMAIN || '',
    webhookSecret: process.env.PB_WEBHOOK_SECRET ? REDACTED_SECRET : '',
  };
}

export default withAuth(handler);

export async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  if (!req.auth.userId) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }

  const user = await prisma.user.findUnique({
    where: { userid: BigInt(req.auth.userId) },
    select: { isOwner: true },
  });

  if (!user?.isOwner) {
    return res.status(403).json({ success: false, error: 'Owner privileges required' });
  }

  if (!validateCsrf(req, res)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }

  if (req.method === 'GET') {
    const rows = await prisma.instanceConfig.findMany({
      where: { key: { in: [...EMAIL_KEYS] } },
    });

    const map = rows.reduce<Record<string, unknown>>((acc, row) => {
      acc[row.key] = row.value;
      return acc;
    }, {});

    const active = await getEmailConfig();
    const hasStoredProvider = typeof map.emailProvider === 'string';
    const storedProvider = hasStoredProvider ? (map.emailProvider as string) : '';
    const env = envPayload();

    return res.json({
      success: true,
      envFallback: !hasStoredProvider && envManaged(),
      envManaged: envManaged(),
      envProvider: env.provider,
      provider: storedProvider,
      from: typeof map.emailFrom === 'string' ? map.emailFrom : '',
      postboundKey: map.emailPbApiKey ? REDACTED_SECRET : '',
      smtpHost: typeof map.emailSmtpHost === 'string' ? map.emailSmtpHost : '',
      smtpPort: map.emailSmtpPort != null ? String(map.emailSmtpPort) : '',
      smtpSecure: map.emailSmtpSecure === true,
      smtpUser: typeof map.emailSmtpUser === 'string' ? map.emailSmtpUser : '',
      smtpPass: map.emailSmtpPass ? REDACTED_SECRET : '',
      userDomain:
        typeof map.emailUserDomain === 'string' && map.emailUserDomain
          ? map.emailUserDomain
          : env.userDomain,
      webhookSecret: map.emailPbWebhookSecret ? REDACTED_SECRET : env.webhookSecret,
      envMailboxDomain: envMailboxDomain(),
      envMailboxWebhookSecret: envMailboxWebhookSecret(),
      activeProvider: active.provider,
      activeFrom: active.from,
      activeSource: active.source,
    });
  }

  if (req.method === 'POST') {
    const {
      provider,
      from,
      postboundKey,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      userDomain,
      webhookSecret,
      mailboxOnly,
    } = req.body ?? {};

    const domain = parseMailboxDomain(userDomain);
    if (domain === null) {
      return res.status(400).json({ success: false, error: 'The mailbox domain is not valid' });
    }

    if (envManaged() || mailboxOnly === true) {
      if (envMailboxDomain() && envMailboxWebhookSecret()) {
        return res.status(403).json({
          success: false,
          error: 'Cannot modify mailbox settings when environment variables are set',
          envManaged: true,
        });
      }

      const updates: { key: string; value: Prisma.InputJsonValue }[] = [];
      if (!envMailboxDomain()) {
        updates.push({ key: 'emailUserDomain', value: domain });
      }
      if (!envMailboxWebhookSecret() && typeof webhookSecret === 'string') {
        updates.push({ key: 'emailPbWebhookSecret', value: webhookSecret.trim() });
      }

      if (updates.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Cannot modify mailbox settings when environment variables are set',
          envManaged: true,
        });
      }

      try {
        await saveConfigRows(updates);
        return res.json({ success: true });
      } catch (error) {
        console.error('Failed to save mailbox config:', error);
        return res.status(500).json({ success: false, error: 'Failed to save email settings' });
      }
    }

    if (provider !== '' && provider !== 'postbound' && provider !== 'smtp') {
      return res.status(400).json({ success: false, error: 'Choose a valid provider' });
    }

    if (typeof from === 'string' && from.trim() && !isValidSender(from.trim())) {
      return res.status(400).json({ success: false, error: 'The sender address is not valid' });
    }

    const port = Number.parseInt(String(smtpPort ?? ''), 10);

    const updates = [
      { key: 'emailProvider', value: provider || '' },
      { key: 'emailFrom', value: typeof from === 'string' ? from.trim() : '' },
      { key: 'emailPbApiKey', value: typeof postboundKey === 'string' ? postboundKey.trim() : '' },
      { key: 'emailSmtpHost', value: typeof smtpHost === 'string' ? smtpHost.trim() : '' },
      {
        key: 'emailSmtpPort',
        value: Number.isFinite(port) && port > 0 ? port : ('' as Prisma.InputJsonValue),
      },
      { key: 'emailSmtpSecure', value: smtpSecure === true },
      { key: 'emailSmtpUser', value: typeof smtpUser === 'string' ? smtpUser.trim() : '' },
      { key: 'emailSmtpPass', value: typeof smtpPass === 'string' ? smtpPass : '' },
      { key: 'emailUserDomain', value: domain },
      {
        key: 'emailPbWebhookSecret',
        value: typeof webhookSecret === 'string' ? webhookSecret.trim() : '',
      },
    ];

    try {
      await saveConfigRows(updates);
      return res.json({ success: true });
    } catch (error) {
      console.error('Failed to save email config:', error);
      return res.status(500).json({ success: false, error: 'Failed to save email settings' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
