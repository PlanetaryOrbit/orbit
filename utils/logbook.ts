import type { APIRequest } from '@/lib/withAuth';
import type { Prisma } from '@prisma/client';

import prisma from './database';

export const LOGBOOK_CREATE_PERMISSIONS = {
  note: 'logbook_note',
  warning: 'logbook_warning',
  promotion: 'logbook_promotion',
  demotion: 'logbook_demotion',
  termination: 'logbook_termination',
} as const;

export type LogbookCreateType = keyof typeof LOGBOOK_CREATE_PERMISSIONS;

export const LOGBOOK_CREATE_TYPES = Object.keys(LOGBOOK_CREATE_PERMISSIONS) as LogbookCreateType[];

export const LOGBOOK_TYPES: string[] = [...LOGBOOK_CREATE_TYPES, 'rank_change'];

export const logbookEntryInclude = {
  admin: { select: { userid: true, username: true } },
} satisfies Prisma.userBookInclude;

type LogbookEntry = Prisma.userBookGetPayload<{ include: typeof logbookEntryInclude }>;

type LogbookAttachment = { name: string; mime: string; size: number; dataUrl: string };

export function isLogbookCreateType(value: unknown): value is LogbookCreateType {
  return typeof value === 'string' && (LOGBOOK_CREATE_TYPES as string[]).includes(value);
}

export function parseRobloxId(value: unknown): bigint | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (!/^\d{1,16}$/.test(String(value))) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? BigInt(parsed) : null;
}

function parseReason(reason: string): { text: string; attachments: LogbookAttachment[] } {
  try {
    const parsed = JSON.parse(reason);
    if (parsed && typeof parsed === 'object' && typeof parsed.text === 'string') {
      return {
        text: parsed.text,
        attachments: Array.isArray(parsed.attachments) ? parsed.attachments.filter(Boolean) : [],
      };
    }
  } catch {
    return { text: reason, attachments: [] };
  }
  return { text: reason, attachments: [] };
}

export function formatLogbookEntry(
  entry: LogbookEntry,
  { includeAttachmentData = false }: { includeAttachmentData?: boolean } = {},
) {
  const { text, attachments } = parseReason(entry.reason);

  return {
    id: entry.id,
    userId: Number(entry.userId),
    type: entry.type,
    text,
    attachments: attachments.map(({ name, mime, size, dataUrl }) => ({
      name,
      mime,
      size,
      ...(includeAttachmentData && { dataUrl }),
    })),
    admin: {
      userId: Number(entry.admin.userid),
      username: entry.admin.username,
    },
    rankBefore: entry.rankBefore,
    rankAfter: entry.rankAfter,
    rankNameBefore: entry.rankNameBefore,
    rankNameAfter: entry.rankNameAfter,
    redacted: Boolean(entry.redacted),
    redactedBy: entry.redactedBy === null ? null : Number(entry.redactedBy),
    redactedAt: entry.redactedAt,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

export async function isWorkspaceMember(workspaceGroupId: number, userId: bigint) {
  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceGroupId_userId: { workspaceGroupId, userId } },
    select: { userId: true },
  });
  return Boolean(member);
}

export async function apiKeyHasPermission(
  req: APIRequest,
  workspaceGroupId: number,
  permission: string,
): Promise<boolean> {
  if (!req.apiKey) return false;

  const member = await prisma.workspaceMember.findUnique({
    where: {
      workspaceGroupId_userId: { workspaceGroupId, userId: req.apiKey.createdById },
    },
    select: {
      isAdmin: true,
      user: {
        select: { roles: { where: { workspaceGroupId }, select: { permissions: true } } },
      },
    },
  });
  if (!member) return false;

  return (
    Boolean(member.isAdmin) ||
    member.user.roles.some((role) => role.permissions.includes(permission))
  );
}

export function missingPermissionError(permission: string) {
  return `API key creator is missing the ${permission} permission`;
}
