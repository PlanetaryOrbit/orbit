import { APIRequest, withKey } from '@/lib/withAuth';
import prisma from '@/utils/database';
import {
  apiKeyHasPermission,
  formatLogbookEntry,
  isWorkspaceMember,
  logbookEntryInclude,
  missingPermissionError,
  parseRobloxId,
} from '@/utils/logbook';
import { logAudit } from '@/utils/logs';
import type { NextApiResponse } from 'next';
import { validate as isUuid } from 'uuid';

const METHOD_PERMISSIONS: Record<string, string> = {
  GET: 'view_logbook',
  PATCH: 'logbook_redact',
  DELETE: 'logbook_delete',
};

export default withKey(handler);

async function handler(req: APIRequest, res: NextApiResponse) {
  const permission = METHOD_PERMISSIONS[req.method ?? ''];
  if (!permission) return res.status(405).json({ success: false, error: 'Method not allowed' });

  const workspaceId = Number.parseInt(req.query.id as string);
  if (!workspaceId) return res.status(400).json({ success: false, error: 'Missing workspace ID' });

  const userId = parseRobloxId(req.query.userId);
  if (!userId) return res.status(400).json({ success: false, error: 'Invalid user ID' });

  const { entryId } = req.query;
  if (typeof entryId !== 'string' || !isUuid(entryId))
    return res.status(400).json({ success: false, error: 'Invalid entry ID' });

  try {
    if (!req.apiKey || !(await apiKeyHasPermission(req, workspaceId, permission)))
      return res.status(403).json({ success: false, error: missingPermissionError(permission) });

    const entry = await prisma.userBook.findFirst({
      where: { id: entryId, workspaceGroupId: workspaceId, userId },
      include: logbookEntryInclude,
    });
    if (!entry) return res.status(404).json({ success: false, error: 'Entry not found' });

    if (req.method === 'GET')
      return res.status(200).json({
        success: true,
        data: formatLogbookEntry(entry, { includeAttachmentData: true }),
      });

    const auditSource = { source: 'api', apiKeyId: req.apiKey.id };

    if (req.method === 'DELETE') {
      await prisma.userBook.delete({ where: { id: entry.id } });
      await logAudit(
        workspaceId,
        req.apiKey.createdById,
        'userbook.delete',
        `userbook:${entry.id}`,
        { entryId: entry.id, type: entry.type, userId: userId.toString(), ...auditSource },
      );
      return res.status(200).json({ success: true });
    }

    const { redacted, adminId: rawAdminId } = req.body || {};
    if (typeof redacted !== 'boolean')
      return res.status(400).json({ success: false, error: 'redacted must be a boolean' });

    const adminId =
      rawAdminId === undefined || rawAdminId === null
        ? req.apiKey.createdById
        : parseRobloxId(rawAdminId);
    if (!adminId) return res.status(400).json({ success: false, error: 'Invalid adminId' });
    if (!(await isWorkspaceMember(workspaceId, adminId)))
      return res
        .status(400)
        .json({ success: false, error: 'adminId is not a member of this workspace' });

    const updated = await prisma.userBook.update({
      where: { id: entry.id },
      data: {
        redacted,
        redactedBy: redacted ? adminId : null,
        redactedAt: redacted ? new Date() : null,
      },
      include: logbookEntryInclude,
    });
    await logAudit(
      workspaceId,
      req.apiKey.createdById,
      redacted ? 'userbook.redact' : 'userbook.unredact',
      `userbook:${entry.id}`,
      { entryId: entry.id, redacted, adminId: adminId.toString(), ...auditSource },
    );

    return res.status(200).json({ success: true, data: formatLogbookEntry(updated) });
  } catch (error) {
    console.error('Error in public API:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
}
