import prisma from '@/utils/database';
import { getEmailConfig } from '@/utils/email';

import { normalizeDomain } from './address';

export interface MailboxConfig {
  domain: string;
  apiKey: string;
  webhookSecret: string | null;
}

const CACHE_TTL_MS = 30_000;

let cache: { value: MailboxConfig | null; expiresAt: number } | null = null;

export function invalidateMailboxConfigCache(): void {
  cache = null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

async function loadConfig(): Promise<MailboxConfig | null> {
  const email = await getEmailConfig();
  if (email.provider !== 'postbound' || !email.postboundKey || !email.from) return null;

  const rows = await prisma.instanceConfig.findMany({
    where: { key: { in: ['emailUserDomain', 'emailPbWebhookSecret'] } },
  });
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));

  const domain =
    normalizeDomain(stored.emailUserDomain) ?? normalizeDomain(process.env.USER_EMAIL_DOMAIN);
  if (!domain) return null;

  return {
    domain,
    apiKey: email.postboundKey,
    webhookSecret: asString(stored.emailPbWebhookSecret) ?? asString(process.env.PB_WEBHOOK_SECRET),
  };
}

export async function getMailboxConfig(): Promise<MailboxConfig | null> {
  if (cache && cache.expiresAt > Date.now()) return cache.value;

  const value = await loadConfig().catch(() => null);
  cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };

  return value;
}
