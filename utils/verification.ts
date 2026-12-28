import * as crypto from 'crypto';
import cache from '@/utils/cache';

import prisma from '@/utils/database';

export const VERIFICATION_TTL_MS = 15 * 60 * 1000;

const CODE_EMOJI = [
  '📋',
  '🎉',
  '🎂',
  '📆',
  '✔️',
  '📃',
  '👍',
  '➕',
  '📢',
  '🐒',
  '🐴',
  '🐑',
  '🐘',
  '🐼',
  '🐧',
  '🐦',
  '🐤',
  '🐥',
  '🐣',
  '🐔',
  '🐍',
  '🐢',
  '🐛',
  '🐝',
  '🐜',
  '🎱',
  '🏉',
  '🎳',
  '⛳',
  '🚵',
  '🚴',
  '🏁',
  '🏇',
];

/** Cryptographically random, same shape as the existing emoji codes. */
export function generateVerificationCode(): string {
  const code = Array.from(
    { length: 11 },
    () => CODE_EMOJI[crypto.randomInt(0, CODE_EMOJI.length)],
  ).join('');

  return `🤖${code}`;
}

export function generateEmailResetCode(): string {
  return crypto.randomInt(100_000, 1_000_000).toString();
}

export function hashEmailResetCode(userId: bigint, code: string): string {
  return crypto.createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

export function isEmailResetCodeValid(
  verification: { userId: bigint; code: string },
  submitted: unknown,
): boolean {
  if (typeof submitted !== 'string' || !/^\d{6}$/.test(submitted.trim())) return false;
  return hashEmailResetCode(verification.userId, submitted.trim()) === verification.code;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(local.length - visible.length, 3))}@${domain}`;
}

export function isVerificationExpired(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() > VERIFICATION_TTL_MS;
}

export async function findLatestResetState(userId: bigint) {
  const records = await prisma.verificationState.findMany({
    where: { userId, isReset: true },
    orderBy: { createdAt: 'desc' },
    take: 1,
  });

  const record = records[0];
  if (!record || isVerificationExpired(record.createdAt)) return null;

  return record;
}

export async function checkResetCodeAttemptLimit(userId: bigint): Promise<boolean> {
  const key = `ratelimit:reset-code:${userId}`;
  const count = await cache.increment(key, 15 * 60);

  return count > 0 && count <= 5;
}
