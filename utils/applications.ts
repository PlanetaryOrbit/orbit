import crypto from 'crypto';

import prisma from '@/utils/database';
import { checkRateLimit, getClientIp, sendRateLimitExceeded } from '@/utils/rateLimit';
import type { NextApiRequest, NextApiResponse } from 'next';

export const APPLICATION_QUESTION_TYPES = [
  'short_text',
  'long_text',
  'multiple_choice',
  'checkboxes',
  'dropdown',
  'number',
  'yes_no',
] as const;

export type ApplicationQuestionType = (typeof APPLICATION_QUESTION_TYPES)[number];

export type ApplicationSettingsShape = {
  enabled: boolean;
  discordWebhookUrl: string | null;
  autoRankOnAccept: boolean;
  defaultCooldownDays: number;
  publicApiKeyConfigured: boolean;
  publicApiKeyPrefix: string | null;
  publicApiKeyCreatedAt: string | null;
  publicApiKeyLastUsedAt: string | null;
};

export function serializeBigInts<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

export function sanitizeText(input: unknown, max = 2000): string {
  if (typeof input !== 'string') return '';
  return input.replace(/\0/g, '').trim().slice(0, max);
}

export function sanitizeOptionalText(input: unknown, max = 2000): string | null {
  const v = sanitizeText(input, max);
  return v ? v : null;
}

export function parsePositiveInt(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input)) {
    const n = Math.floor(input);
    return n >= 0 ? n : null;
  }
  if (typeof input === 'string' && input.trim() !== '') {
    const n = Number(input);
    if (Number.isFinite(n)) {
      const i = Math.floor(n);
      return i >= 0 ? i : null;
    }
  }
  return null;
}

export function isValidQuestionType(type: unknown): type is ApplicationQuestionType {
  return (
    typeof type === 'string' && (APPLICATION_QUESTION_TYPES as readonly string[]).includes(type)
  );
}

export function normalizeQuestionOptions(
  type: ApplicationQuestionType,
  options: unknown,
): string[] {
  if (!['multiple_choice', 'checkboxes', 'dropdown'].includes(type)) return [];
  if (!Array.isArray(options)) return [];
  const cleaned = options.map((o) => sanitizeText(o, 120)).filter(Boolean);
  return Array.from(new Set(cleaned)).slice(0, 25);
}

export function validateQuestionPayload(body: any) {
  const label = sanitizeText(body?.label, 200);
  const helpText = sanitizeOptionalText(body?.helpText, 500);
  const type = body?.type;
  const required = Boolean(body?.required);
  const minLength =
    body?.minLength == null || body?.minLength === '' ? null : parsePositiveInt(body?.minLength);
  const maxLength =
    body?.maxLength == null || body?.maxLength === '' ? null : parsePositiveInt(body?.maxLength);
  const order = body?.order == null ? null : parsePositiveInt(body?.order);

  if (!label) return { error: 'Question label is required' };
  if (!isValidQuestionType(type)) return { error: 'Invalid question type' };
  const options = normalizeQuestionOptions(type, body?.options);
  if (['multiple_choice', 'checkboxes', 'dropdown'].includes(type) && options.length < 2) {
    return { error: 'Choice questions require at least 2 options' };
  }
  if (minLength != null && maxLength != null && minLength > maxLength) {
    return { error: 'minLength cannot be greater than maxLength' };
  }
  return {
    value: {
      label,
      helpText,
      type,
      options: options.length ? options : null,
      required,
      minLength,
      maxLength,
      order: order ?? 0,
    },
  };
}

export async function getOrCreateApplicationSettings(workspaceGroupId: number) {
  return (prisma as any).applicationSettings.upsert({
    where: { workspaceGroupId },
    create: { workspaceGroupId },
    update: {},
  });
}

export function shapeApplicationSettings(row: any): ApplicationSettingsShape {
  return {
    enabled: !!row?.enabled,
    discordWebhookUrl: row?.discordWebhookUrl ?? null,
    autoRankOnAccept: !!row?.autoRankOnAccept,
    defaultCooldownDays: Number.isFinite(row?.defaultCooldownDays) ? row.defaultCooldownDays : 0,
    publicApiKeyConfigured: !!row?.publicApiKeyHash,
    publicApiKeyPrefix: row?.publicApiKeyPrefix ?? null,
    publicApiKeyCreatedAt: row?.publicApiKeyCreatedAt
      ? new Date(row.publicApiKeyCreatedAt).toISOString()
      : null,
    publicApiKeyLastUsedAt: row?.publicApiKeyLastUsedAt
      ? new Date(row.publicApiKeyLastUsedAt).toISOString()
      : null,
  };
}

export function generatePublicApiKey() {
  const raw = `orbit_app_${crypto.randomBytes(24).toString('hex')}`;
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const prefix = raw.slice(0, 14);
  return { raw, hash, prefix };
}

export function hashPublicApiKey(key: string) {
  return crypto.createHash('sha256').update(key).digest('hex');
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export async function authenticatePublicApplicationApi(
  req: NextApiRequest,
  res: NextApiResponse,
  workspaceGroupId: number,
) {
  const auth = req.headers.authorization;
  const token =
    typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')
      ? auth.slice(7).trim()
      : typeof req.headers['x-orbit-app-key'] === 'string'
        ? String(req.headers['x-orbit-app-key']).trim()
        : '';

  if (!token) {
    res.status(401).json({ success: false, error: 'Missing API key' });
    return null;
  }

  const settings = await (prisma as any).applicationSettings.findUnique({
    where: { workspaceGroupId },
  });
  if (!settings?.enabled) {
    res.status(403).json({ success: false, error: 'Applications are disabled for this workspace' });
    return null;
  }
  if (!settings.publicApiKeyHash) {
    res
      .status(401)
      .json({ success: false, error: 'Public applications API key is not configured' });
    return null;
  }

  const hash = hashPublicApiKey(token);
  if (!safeEqual(hash, settings.publicApiKeyHash)) {
    res.status(401).json({ success: false, error: 'Invalid API key' });
    return null;
  }

  (prisma as any).applicationSettings
    .update({
      where: { workspaceGroupId },
      data: { publicApiKeyLastUsedAt: new Date() },
    })
    .catch(() => {});

  return settings;
}

export async function enforcePublicRateLimit(
  req: NextApiRequest,
  res: NextApiResponse,
  scope: string,
  max: number,
  windowMs: number,
) {
  const ip = getClientIp(req) || 'unknown';
  const key = `applications:${scope}:${ip}`;
  const allowed = await checkRateLimit(req, key, max, windowMs);
  if (!allowed) {
    sendRateLimitExceeded(res);
    return false;
  }
  return true;
}

export async function rateLimitPublic(
  req: NextApiRequest,
  res: NextApiResponse,
  action: string,
  max: number,
  windowMs: number,
) {
  const allowed = await checkRateLimit(req, action, max, windowMs);
  if (!allowed) {
    sendRateLimitExceeded(res);
    return false;
  }
  return true;
}

export function parseRobloxUserId(input: unknown): bigint | null {
  if (typeof input === 'bigint') return input > 0n ? input : null;
  if (typeof input === 'number' && Number.isFinite(input) && input > 0)
    return BigInt(Math.floor(input));
  if (typeof input === 'string' && /^\d+$/.test(input.trim())) {
    try {
      const v = BigInt(input.trim());
      return v > 0n ? v : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function getRobloxUsernameSafe(userId: bigint): Promise<string | null> {
  try {
    const res = await fetch(`https://users.roblox.com/v1/users/${userId.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.name === 'string' ? data.name : null;
  } catch {
    return null;
  }
}

export async function getRobloxUserCreatedSafe(userId: bigint): Promise<Date | null> {
  try {
    const res = await fetch(`https://users.roblox.com/v1/users/${userId.toString()}`);
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.created === 'string' ? new Date(data.created) : null;
  } catch {
    return null;
  }
}

export function validateAnswerValue(
  question: any,
  raw: unknown,
): { ok: true; value: any } | { ok: false; error: string } {
  const type = String(question.type);
  const label = question.label || 'This field';
  const required = !!question.required;
  const options: string[] = Array.isArray(question.options) ? question.options.map(String) : [];

  const isEmpty =
    raw === undefined ||
    raw === null ||
    (typeof raw === 'string' && raw.trim() === '') ||
    (Array.isArray(raw) && raw.length === 0);

  if (required && isEmpty) return { ok: false, error: `"${label}" is required.` };

  if (!required && isEmpty) {
    if (type === 'checkboxes') return { ok: true, value: [] };
    return { ok: true, value: null };
  }

  switch (type) {
    case 'short_text':
    case 'long_text': {
      if (typeof raw !== 'string') return { ok: false, error: `"${label}" must be text.` };
      const v = sanitizeText(raw, type === 'short_text' ? 300 : 5000);
      if (question.minLength && v.length < question.minLength)
        return {
          ok: false,
          error: `"${label}" must be at least ${question.minLength} characters.`,
        };
      if (question.maxLength && v.length > question.maxLength)
        return { ok: false, error: `"${label}" must be at most ${question.maxLength} characters.` };
      if (required && !v) return { ok: false, error: `"${label}" is required.` };
      return { ok: true, value: v };
    }
    case 'number': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
      if (!Number.isFinite(n)) return { ok: false, error: `"${label}" must be a number.` };
      if (question.minLength != null && n < question.minLength)
        return { ok: false, error: `"${label}" must be at least ${question.minLength}.` };
      if (question.maxLength != null && n > question.maxLength)
        return { ok: false, error: `"${label}" must be at most ${question.maxLength}.` };
      return { ok: true, value: n };
    }
    case 'yes_no': {
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      if (raw === 'yes' || raw === 'true') return { ok: true, value: true };
      if (raw === 'no' || raw === 'false') return { ok: true, value: false };
      return { ok: false, error: `"${label}" must be yes or no.` };
    }
    case 'multiple_choice':
    case 'dropdown': {
      if (typeof raw !== 'string')
        return { ok: false, error: `"${label}" must be a valid option.` };
      const v = sanitizeText(raw, 120);
      if (!options.includes(v))
        return { ok: false, error: `"${label}" contains an invalid option.` };
      return { ok: true, value: v };
    }
    case 'checkboxes': {
      if (!Array.isArray(raw)) return { ok: false, error: `"${label}" must be a list of options.` };
      const vals = Array.from(new Set(raw.map((v) => sanitizeText(v, 120)).filter(Boolean)));
      for (const v of vals) {
        if (!options.includes(v))
          return { ok: false, error: `"${label}" contains an invalid option.` };
      }
      if (required && vals.length === 0) return { ok: false, error: `"${label}" is required.` };
      return { ok: true, value: vals };
    }
    default:
      return { ok: false, error: `Unsupported question type for "${label}".` };
  }
}

export async function getWorkspaceMemberRank(
  workspaceGroupId: number,
  robloxUserId: bigint,
): Promise<number | null> {
  const rank = await prisma.rank.findFirst({
    where: { workspaceGroupId, userId: robloxUserId },
    select: { rankId: true },
  });
  if (rank?.rankId != null) return Number(rank.rankId);

  try {
    const membershipRes = await fetch(
      `https://groups.roblox.com/v2/users/${robloxUserId.toString()}/groups/roles`,
    );
    if (!membershipRes.ok) return null;
    const data = await membershipRes.json();
    const entry = (data?.data || []).find(
      (g: any) => Number(g?.group?.id) === Number(workspaceGroupId),
    );
    return entry?.role?.rank != null ? Number(entry.role.rank) : null;
  } catch {
    return null;
  }
}

export function daysSince(date: Date): number {
  return Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
}

export async function computeEligibility(args: {
  workspaceGroupId: number;
  position: any;
  robloxUserId: bigint;
}) {
  const { workspaceGroupId, position, robloxUserId } = args;
  const reasons: string[] = [];
  const now = new Date();

  if (position.status !== 'open') reasons.push('This position is closed.');
  if (position.closeDate && new Date(position.closeDate) <= now)
    reasons.push('This position is no longer accepting applications.');

  const [memberRank, robloxCreatedAt, pendingCount, latestDecision] = await Promise.all([
    getWorkspaceMemberRank(workspaceGroupId, robloxUserId),
    getRobloxUserCreatedSafe(robloxUserId),
    (prisma as any).applicationSubmission.count({
      where: {
        workspaceGroupId,
        applicantRobloxId: robloxUserId,
        status: 'pending',
      },
    }),
    (prisma as any).applicationSubmission.findFirst({
      where: {
        workspaceGroupId,
        positionId: position.id,
        applicantRobloxId: robloxUserId,
        status: { in: ['denied', 'accepted'] },
      },
      orderBy: { reviewedAt: 'desc' },
      select: { status: true, reviewedAt: true, createdAt: true },
    }),
  ]);

  if (position.minGroupRank != null) {
    if (memberRank == null)
      reasons.push(`You must be in the group (minimum rank ${position.minGroupRank}).`);
    else if (memberRank < position.minGroupRank)
      reasons.push(
        `Your group rank (${memberRank}) is below the minimum required (${position.minGroupRank}).`,
      );
  }

  if (position.minAccountAgeDays != null) {
    if (!robloxCreatedAt) reasons.push('Could not verify Roblox account age. Please try again.');
    else {
      const age = daysSince(robloxCreatedAt);
      if (age < position.minAccountAgeDays)
        reasons.push(
          `Your Roblox account age (${age} days) is below the minimum (${position.minAccountAgeDays} days).`,
        );
    }
  }

  const cooldownDays = Number(position.cooldownDays || 0);
  if (cooldownDays > 0 && latestDecision?.status === 'denied') {
    const basis = latestDecision.reviewedAt || latestDecision.createdAt;
    const since = daysSince(new Date(basis));
    if (since < cooldownDays) {
      reasons.push(
        `You are on cooldown after a denial. Try again in ${cooldownDays - since} day(s).`,
      );
    }
  }

  const maxOpen = Number(position.maxOpenApplications || 1);
  const pendingForPosition = await (prisma as any).applicationSubmission.count({
    where: {
      workspaceGroupId,
      positionId: position.id,
      applicantRobloxId: robloxUserId,
      status: 'pending',
    },
  });
  if (pendingForPosition >= maxOpen) {
    reasons.push(
      maxOpen <= 1
        ? 'You already have a pending application for this position.'
        : `You already have the maximum number of pending applications (${maxOpen}) for this position.`,
    );
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    meta: {
      memberRank,
      accountAgeDays: robloxCreatedAt ? daysSince(robloxCreatedAt) : null,
      pendingApplicationsTotal: pendingCount,
      pendingApplicationsForPosition: pendingForPosition,
    },
  };
}

export async function sendApplicationDiscordWebhook(url: string, payload: any) {
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {}
}

export function getBaseUrl(req: NextApiRequest) {
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const host = req.headers.host;
  if (!host) return process.env.PUBLIC_URL || '';
  return `${proto}://${host}`;
}
