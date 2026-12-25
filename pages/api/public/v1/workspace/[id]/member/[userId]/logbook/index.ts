import { APIRequest, withKey } from '@/lib/withAuth';
import prisma from '@/utils/database';
import {
  LOGBOOK_CREATE_PERMISSIONS,
  LOGBOOK_CREATE_TYPES,
  LOGBOOK_TYPES,
  apiKeyHasPermission,
  formatLogbookEntry,
  isLogbookCreateType,
  isWorkspaceMember,
  logbookEntryInclude,
  missingPermissionError,
  parseRobloxId,
} from '@/utils/logbook';
import { logAudit } from '@/utils/logs';
import type { NextApiResponse } from 'next';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export default withKey(handler);

async function handler(req: APIRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Method not allowed' });

  const workspaceId = Number.parseInt(req.query.id as string);
  if (!workspaceId) return res.status(400).json({ success: false, error: 'Missing workspace ID' });

  const userId = parseRobloxId(req.query.userId);
  if (!userId) return res.status(400).json({ success: false, error: 'Invalid user ID' });

  try {
    if (req.method === 'GET') return await listEntries(req, res, workspaceId, userId);
    return await createEntry(req, res, workspaceId, userId);
  } catch (error) {
    console.error('Error in public API:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
}

function parseIntParam(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  return typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

async function listEntries(
  req: APIRequest,
  res: NextApiResponse,
  workspaceId: number,
  userId: bigint,
) {
  if (!(await apiKeyHasPermission(req, workspaceId, 'view_logbook')))
    return res.status(403).json({ success: false, error: missingPermissionError('view_logbook') });

  const { type } = req.query;
  if (type !== undefined && (typeof type !== 'string' || !LOGBOOK_TYPES.includes(type)))
    return res.status(400).json({
      success: false,
      error: `Invalid type. Must be one of: ${LOGBOOK_TYPES.join(', ')}`,
    });

  const limit = parseIntParam(req.query.limit, DEFAULT_LIMIT);
  if (limit === null || limit < 1 || limit > MAX_LIMIT)
    return res
      .status(400)
      .json({ success: false, error: `limit must be between 1 and ${MAX_LIMIT}` });

  const offset = parseIntParam(req.query.offset, 0);
  if (offset === null)
    return res.status(400).json({ success: false, error: 'offset must be 0 or greater' });

  const where = { workspaceGroupId: workspaceId, userId, ...(type && { type }) };
  const [entries, total] = await Promise.all([
    prisma.userBook.findMany({
      where,
      include: logbookEntryInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      skip: offset,
    }),
    prisma.userBook.count({ where }),
  ]);

  return res.status(200).json({
    success: true,
    data: entries.map((entry) => formatLogbookEntry(entry)),
    total,
  });
}

async function createEntry(
  req: APIRequest,
  res: NextApiResponse,
  workspaceId: number,
  userId: bigint,
) {
  const { type, text, adminId: rawAdminId } = req.body || {};

  if (!isLogbookCreateType(type))
    return res.status(400).json({
      success: false,
      error: `Invalid type. Must be one of: ${LOGBOOK_CREATE_TYPES.join(', ')}`,
    });
  if (typeof text !== 'string' || !text.trim())
    return res.status(400).json({ success: false, error: 'text is required' });

  const permission = LOGBOOK_CREATE_PERMISSIONS[type];
  if (!req.apiKey || !(await apiKeyHasPermission(req, workspaceId, permission)))
    return res.status(403).json({ success: false, error: missingPermissionError(permission) });

  const adminId =
    rawAdminId === undefined || rawAdminId === null
      ? req.apiKey.createdById
      : parseRobloxId(rawAdminId);
  if (!adminId) return res.status(400).json({ success: false, error: 'Invalid adminId' });

  if (adminId === userId)
    return res
      .status(400)
      .json({ success: false, error: 'Staff cannot add logbook entries to themselves' });
  if (!(await isWorkspaceMember(workspaceId, userId)))
    return res
      .status(404)
      .json({ success: false, error: 'User is not a member of this workspace' });
  if (!(await isWorkspaceMember(workspaceId, adminId)))
    return res
      .status(400)
      .json({ success: false, error: 'adminId is not a member of this workspace' });

  const entry = await prisma.userBook.create({
    data: {
      userId,
      type,
      workspaceGroupId: workspaceId,
      reason: JSON.stringify({ text: text.trim(), attachments: [] }),
      adminId,
    },
    include: logbookEntryInclude,
  });

  await logAudit(workspaceId, req.apiKey.createdById, 'userbook.create', `userbook:${entry.id}`, {
    type,
    userId: userId.toString(),
    adminId: adminId.toString(),
    source: 'api',
    apiKeyId: req.apiKey.id,
  });

  return res.status(201).json({ success: true, data: formatLogbookEntry(entry) });
}
